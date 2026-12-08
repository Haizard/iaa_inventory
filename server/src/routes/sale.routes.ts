import { Router, Response } from 'express';
import prisma from '../lib/prisma';
import { recordStockMovements } from '../lib/stock';
import { invalidateIntelligenceCache } from '../lib/report-engine';
import { authenticate, requireModule, AuthRequest } from '../middleware/auth.middleware';

const router = Router();
router.use(authenticate);
router.use(requireModule('sales'));

const SALE_STATUSES = ['COMPLETED', 'PENDING', 'CANCELLED'] as const;
type SaleStatus = (typeof SALE_STATUSES)[number];

/** Thrown inside a transaction to abort it with a customer-facing message. */
class StockError extends Error {}

// GET /api/sales
router.get('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const sales = await prisma.sale.findMany({
      include: {
        user: { select: { id: true, name: true } },
        customer: { select: { id: true, name: true } },
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(sales);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/sales/:id
router.get('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const sale = await prisma.sale.findUnique({
      where: { id: String(req.params.id) },
      include: {
        user: { select: { id: true, name: true } },
        items: { include: { product: true } },
      },
    });
    if (!sale) {
      res.status(404).json({ message: 'Sale not found' });
      return;
    }
    res.json(sale);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/sales
router.post('/', async (req: AuthRequest, res: Response): Promise<void> => {
  const { items } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ message: 'Sale must have at least one item' });
    return;
  }

  for (const item of items) {
    const quantity = Number(item?.quantity);
    const unitPrice = Number(item?.unitPrice);

    if (!item?.productId || !Number.isInteger(quantity) || quantity <= 0) {
      res.status(400).json({ message: 'Every sale item needs a product and a whole quantity above zero' });
      return;
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      res.status(400).json({ message: 'Every sale item needs a valid unit price' });
      return;
    }
  }

  try {
    const sale = await prisma.$transaction(async (tx) => {
      const saleItemsData: { productId: string; quantity: number; unitPrice: number; subtotal: number }[] = [];
      let totalAmount = 0;

      for (const item of items) {
        const productId = String(item.productId);
        const quantity = Number(item.quantity);
        const unitPrice = Number(item.unitPrice);

        const product = await tx.product.findUnique({
          where: { id: productId },
          select: { name: true },
        });
        if (!product) throw new StockError(`Product ${productId} not found`);

        // Conditional decrement: the update only lands while the row still has
        // enough stock, so two concurrent checkouts cannot oversell. Checking
        // stock in a separate query before the transaction (the previous
        // approach) left a window where both sales passed the check.
        const updated = await tx.product.updateMany({
          where: { id: productId, quantity: { gte: quantity } },
          data: { quantity: { decrement: quantity } },
        });
        if (updated.count === 0) {
          throw new StockError(`Insufficient stock for ${product.name}`);
        }

        const subtotal = quantity * unitPrice;
        totalAmount += subtotal;
        saleItemsData.push({ productId, quantity, unitPrice, subtotal });
      }

      return tx.sale.create({
        data: {
          invoiceNo: `INV-${Date.now()}`,
          totalAmount,
          userId: req.user!.id,
          customerId: req.body.customerId || null,
          items: { create: saleItemsData },
        },
        include: {
          items: { include: { product: { select: { id: true, name: true } } } },
          user: { select: { id: true, name: true } },
          customer: { select: { id: true, name: true } },
        },
      });
    });

    await recordStockMovements(
      sale.items.map((item) => ({
        productId: item.productId,
        type: 'SALE' as const,
        quantity: -item.quantity,
        reason: 'Sold at the counter',
        reference: sale.invoiceNo,
        userId: req.user!.id,
      }))
    );

    invalidateIntelligenceCache();
    res.status(201).json(sale);
  } catch (error) {
    if (error instanceof StockError) {
      res.status(400).json({ message: error.message });
      return;
    }
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/sales/:id/status
// Cancelling a sale puts its quantities back on the shelf; reopening a
// cancelled sale takes them off again.
router.patch('/:id/status', async (req: AuthRequest, res: Response): Promise<void> => {
  const status = String(req.body.status ?? '').toUpperCase();

  if (!SALE_STATUSES.includes(status as SaleStatus)) {
    res.status(400).json({ message: `Status must be one of ${SALE_STATUSES.join(', ')}` });
    return;
  }

  try {
    const sale = await prisma.sale.findUnique({
      where: { id: String(req.params.id) },
      include: { items: true },
    });

    if (!sale) {
      res.status(404).json({ message: 'Sale not found' });
      return;
    }

    if (sale.status === status) {
      res.json(sale);
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const restoring = status === 'CANCELLED';
      const reopening = sale.status === 'CANCELLED';

      if (restoring) {
        for (const item of sale.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { quantity: { increment: item.quantity } },
          });
        }
      }

      if (reopening && !restoring) {
        for (const item of sale.items) {
          const applied = await tx.product.updateMany({
            where: { id: item.productId, quantity: { gte: item.quantity } },
            data: { quantity: { decrement: item.quantity } },
          });
          if (applied.count === 0) {
            throw new StockError('Not enough stock to reopen this sale. Receive stock first.');
          }
        }
      }

      return tx.sale.update({
        where: { id: sale.id },
        data: { status: status as SaleStatus },
      });
    });

    await recordStockMovements(
      sale.items.map((item) => ({
        productId: item.productId,
        type: (status === 'CANCELLED' ? 'CANCELLATION' : 'SALE') as 'CANCELLATION' | 'SALE',
        quantity: status === 'CANCELLED' ? item.quantity : -item.quantity,
        reason: status === 'CANCELLED' ? 'Sale cancelled' : 'Cancelled sale reopened',
        reference: sale.invoiceNo,
        userId: req.user!.id,
      }))
    );

    res.json(updated);
  } catch (error) {
    if (error instanceof StockError) {
      res.status(400).json({ message: error.message });
      return;
    }
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
