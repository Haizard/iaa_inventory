import { Router, Response } from 'express';
import { OrderStatus } from '@prisma/client';
import prisma from '../lib/prisma';
import {
  authenticate,
  requireAnyPermission,
  AuthRequest,
} from '../middleware/auth.middleware';
import { recordStockMovements } from '../lib/stock';

const router = Router();
router.use(authenticate);

/**
 * Online orders are a sales artefact, so anyone who can read or record a sale
 * can see them, and anyone who can record a sale can move one forward.
 */
const canRead = requireAnyPermission(['sales.read', 'sales.create', 'reports.view']);
const canHandle = requireAnyPermission(['sales.create', 'sales.edit']);

/**
 * Allowed transitions. COMPLETED and CANCELLED are terminal, which is also what
 * guarantees stock is only deducted once: the goods leave the shop exactly when
 * an order enters COMPLETED, and it can never enter it twice.
 */
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'READY', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

const ORDER_INCLUDE = {
  customer: { select: { id: true, name: true, email: true, phone: true, address: true } },
  handledBy: { select: { id: true, name: true } },
  items: { orderBy: { position: 'asc' as const } },
};

const toOrder = (order: any) => ({
  ...order,
  subtotal: Number(order.subtotal),
  totalAmount: Number(order.totalAmount),
  items: (order.items ?? []).map((item: any) => ({
    ...item,
    unitPrice: Number(item.unitPrice),
    subtotal: Number(item.subtotal),
  })),
});

// GET /api/orders?status=&search=&page=&pageSize=
router.get('/', canRead, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { status, search } = req.query;

    const where: any = {
      ...(status && String(status) !== 'ALL' ? { status: String(status) as OrderStatus } : {}),
      ...(search
        ? {
            OR: [
              { reference: { contains: String(search), mode: 'insensitive' } },
              { customer: { name: { contains: String(search), mode: 'insensitive' } } },
              { customer: { email: { contains: String(search), mode: 'insensitive' } } },
              { customer: { phone: { contains: String(search), mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const paginated = req.query.page !== undefined || req.query.pageSize !== undefined;
    const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
    const pageSize = Math.min(100, Math.max(1, Math.floor(Number(req.query.pageSize)) || 20));

    const [items, total] = await prisma.$transaction([
      prisma.order.findMany({
        where,
        include: ORDER_INCLUDE,
        orderBy: { createdAt: 'desc' },
        ...(paginated ? { skip: (page - 1) * pageSize, take: pageSize } : {}),
      }),
      prisma.order.count({ where }),
    ]);

    if (!paginated) {
      res.json(items.map(toOrder));
      return;
    }

    res.json({
      items: items.map(toOrder),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/orders/summary — counters for the page header and the sidebar badge
router.get('/summary', canRead, async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const grouped = await prisma.order.groupBy({
      by: ['status'],
      _count: { _all: true },
    });

    const counts: Record<string, number> = {
      PENDING: 0,
      CONFIRMED: 0,
      PREPARING: 0,
      READY: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    };
    for (const row of grouped) counts[row.status] = row._count._all;

    res.json({
      counts,
      open: counts.PENDING + counts.CONFIRMED + counts.PREPARING + counts.READY,
      awaitingAction: counts.PENDING,
    });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/orders/:id
router.get('/:id', canRead, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: String(req.params.id) },
      include: ORDER_INCLUDE,
    });
    if (!order) {
      res.status(404).json({ message: 'Order not found' });
      return;
    }
    res.json(toOrder(order));
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/orders/:id/status — move an order along its lifecycle
router.patch('/:id/status', canHandle, async (req: AuthRequest, res: Response): Promise<void> => {
  const id = String(req.params.id);
  const next = String(req.body?.status ?? '') as OrderStatus;

  if (!Object.keys(TRANSITIONS).includes(next)) {
    res.status(400).json({ message: 'Unknown order status' });
    return;
  }

  try {
    const existing = await prisma.order.findUnique({
      where: { id },
      include: { items: { orderBy: { position: 'asc' } } },
    });

    if (!existing) {
      res.status(404).json({ message: 'Order not found' });
      return;
    }

    if (!TRANSITIONS[existing.status].includes(next)) {
      res.status(400).json({
        message:
          existing.status === next
            ? `This order is already ${next.toLowerCase()}`
            : `An order that is ${existing.status.toLowerCase()} cannot become ${next.toLowerCase()}`,
      });
      return;
    }

    // Completing an order means the goods left the shop, so stock moves here —
    // once, because COMPLETED is terminal.
    const shortages: { sku: string; name: string; ordered: number; available: number }[] = [];
    const ledger: {
      productId: string;
      type: 'SALE';
      quantity: number;
      balanceAfter: number;
      reason: string;
      userId: string;
    }[] = [];

    const updated = await prisma.$transaction(async (tx) => {
      if (next === 'COMPLETED') {
        for (const item of existing.items) {
          if (!item.productId) continue;

          const product = await tx.product.findUnique({
            where: { id: item.productId },
            select: { id: true, name: true, sku: true, quantity: true },
          });
          if (!product) continue;

          // Never drive stock negative: a short pick is recorded as a shortage
          // for staff to resolve, and the ledger shows what actually left.
          const deduction = Math.min(item.quantity, Math.max(product.quantity, 0));
          if (deduction < item.quantity) {
            shortages.push({
              sku: product.sku,
              name: product.name,
              ordered: item.quantity,
              available: product.quantity,
            });
          }
          if (deduction === 0) continue;

          const balanceAfter = product.quantity - deduction;
          await tx.product.update({
            where: { id: product.id },
            data: { quantity: balanceAfter },
          });

          ledger.push({
            productId: product.id,
            type: 'SALE',
            quantity: -deduction,
            balanceAfter,
            reason: `Online order ${existing.reference}`,
            userId: req.user!.id,
          });
        }
      }

      return tx.order.update({
        where: { id },
        data: {
          status: next,
          handledById: req.user!.id,
        },
        include: ORDER_INCLUDE,
      });
    });

    if (ledger.length) {
      await recordStockMovements(ledger);
    }

    res.json({ ...toOrder(updated), shortages });
  } catch (error) {
    console.error('[orders] status change failed:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
