import { Router, Response } from 'express';
import { Prisma, InvoiceStatus, FulfilmentMethod } from '@prisma/client';
import prisma from '../lib/prisma';
import { customerAuthenticate, CustomerRequest } from '../middleware/customer-auth.middleware';
import { daysUntil } from '../lib/reminders';

const router = Router();
router.use(customerAuthenticate);

const VISIBLE_STATUSES: InvoiceStatus[] = ['ISSUED', 'PAID', 'CONVERTED'];

const invoicesFor = (customerId: string): Prisma.InvoiceWhereInput => ({
  customerId,
  status: { in: VISIBLE_STATUSES },
});

function toPortalInvoice(invoice: any) {
  const total = Number(invoice.totalAmount);
  const paid = Number(invoice.amountPaid);
  const targetDate = invoice.dueDate ?? invoice.validUntil;
  const days = daysUntil(targetDate);

  return {
    id: invoice.id,
    number: invoice.number,
    type: invoice.type,
    status: invoice.status,
    currency: invoice.currency,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    validUntil: invoice.validUntil,
    totalAmount: total,
    amountPaid: paid,
    balance: Math.max(total - paid, 0),
    customerName: invoice.customerName,
    notes: invoice.notes,
    terms: invoice.terms,
    createdAt: invoice.createdAt,
    daysUntilDue: days,
    isOverdue: invoice.status === 'ISSUED' && days !== null && days < 0,
    isDueSoon: invoice.status === 'ISSUED' && days !== null && days >= 0 && days <= 7,
    items: invoice.items ?? undefined,
    reminders: invoice.reminders ?? undefined,
  };
}

// GET /api/customer-portal/summary
router.get('/summary', async (req: CustomerRequest, res: Response): Promise<void> => {
  try {
    const invoices = await prisma.invoice.findMany({
      where: invoicesFor(req.customer!.id),
      select: {
        type: true,
        status: true,
        totalAmount: true,
        amountPaid: true,
        dueDate: true,
        validUntil: true,
      },
    });

    let outstanding = 0;
    let overdue = 0;
    let dueSoon = 0;
    let nextDue: Date | null = null;

    for (const invoice of invoices) {
      const balance = Math.max(Number(invoice.totalAmount) - Number(invoice.amountPaid), 0);
      if (invoice.type === 'INVOICE' && invoice.status === 'ISSUED') outstanding += balance;

      const days = daysUntil(invoice.dueDate ?? invoice.validUntil);
      if (invoice.status === 'ISSUED' && days !== null && days < 0) overdue += 1;
      if (invoice.status === 'ISSUED' && days !== null && days >= 0 && days <= 7) dueSoon += 1;
      if (invoice.status === 'ISSUED' && days !== null && days >= 0) {
        const target = invoice.dueDate ?? invoice.validUntil;
        if (target && (!nextDue || target < nextDue)) nextDue = target;
      }
    }

    res.json({
      invoiceCount: invoices.length,
      outstanding,
      overdue,
      dueSoon,
      nextDue,
    });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/customer-portal/invoices
router.get('/invoices', async (req: CustomerRequest, res: Response): Promise<void> => {
  try {
    const invoices = await prisma.invoice.findMany({
      where: invoicesFor(req.customer!.id),
      orderBy: { issueDate: 'desc' },
      include: {
        items: { orderBy: { position: 'asc' }, select: { id: true, name: true, quantity: true, unit: true, unitPrice: true, subtotal: true } },
      },
    });
    res.json(invoices.map(toPortalInvoice));
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/customer-portal/invoices/:id
router.get('/invoices/:id', async (req: CustomerRequest, res: Response): Promise<void> => {
  try {
    const invoice = await prisma.invoice.findFirst({
      where: { id: String(req.params.id), ...invoicesFor(req.customer!.id) },
      include: {
        items: { orderBy: { position: 'asc' } },
        reminders: {
          orderBy: { sentAt: 'desc' },
          select: { id: true, channel: true, message: true, sentAt: true },
        },
      },
    });
    if (!invoice) {
      res.status(404).json({ message: 'Document not found' });
      return;
    }
    res.json(toPortalInvoice(invoice));
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/customer-portal/reminders
router.get('/reminders', async (req: CustomerRequest, res: Response): Promise<void> => {
  try {
    const reminders = await prisma.paymentReminder.findMany({
      where: { customerId: req.customer!.id },
      orderBy: { sentAt: 'desc' },
      take: 100,
      include: {
        invoice: {
          select: {
            id: true,
            number: true,
            type: true,
            status: true,
            totalAmount: true,
            dueDate: true,
          },
        },
      },
    });
    res.json(
      reminders.map((reminder) => ({
        id: reminder.id,
        channel: reminder.channel,
        message: reminder.message,
        sentAt: reminder.sentAt,
        invoice: {
          ...reminder.invoice,
          totalAmount: Number(reminder.invoice.totalAmount),
        },
      }))
    );
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// ─── Online orders ───────────────────────────────────────────────────────────
// An order is a request, not a sale: nothing is deducted from stock until staff
// complete it from the admin Orders page.

const ORDER_INCLUDE = {
  items: { orderBy: { position: 'asc' as const } },
};

const toPortalOrder = (order: any) => ({
  id: order.id,
  reference: order.reference,
  status: order.status,
  fulfilment: order.fulfilment,
  subtotal: Number(order.subtotal),
  totalAmount: Number(order.totalAmount),
  currency: order.currency,
  deliveryName: order.deliveryName,
  deliveryPhone: order.deliveryPhone,
  deliveryAddress: order.deliveryAddress,
  notes: order.notes,
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
  cancellable: order.status === 'PENDING',
  items: (order.items ?? []).map((item: any) => ({
    id: item.id,
    productId: item.productId,
    name: item.name,
    sku: item.sku,
    unit: item.unit,
    quantity: item.quantity,
    unitPrice: Number(item.unitPrice),
    subtotal: Number(item.subtotal),
  })),
});

const orderReference = (): string =>
  `ORD-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

// POST /api/customer-portal/orders
router.post('/orders', async (req: CustomerRequest, res: Response): Promise<void> => {
  const rawItems = req.body?.items;

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    res.status(400).json({ message: 'Your cart is empty' });
    return;
  }
  if (rawItems.length > 50) {
    res.status(400).json({ message: 'An order can hold at most 50 different products' });
    return;
  }

  const wanted: { productId: string; quantity: number }[] = [];
  for (const item of rawItems) {
    const productId = typeof item?.productId === 'string' ? item.productId : '';
    const quantity = Number(item?.quantity);
    if (!productId || !Number.isInteger(quantity) || quantity <= 0 || quantity > 10_000) {
      res.status(400).json({ message: 'Every item needs a product and a whole quantity above zero' });
      return;
    }
    wanted.push({ productId, quantity });
  }

  const fulfilment: FulfilmentMethod =
    String(req.body?.fulfilment).toUpperCase() === 'DELIVERY' ? 'DELIVERY' : 'PICKUP';

  const deliveryAddress = String(req.body?.deliveryAddress ?? '').trim() || null;
  if (fulfilment === 'DELIVERY' && !deliveryAddress) {
    res.status(400).json({ message: 'Add a delivery address so we know where to take the order' });
    return;
  }

  try {
    const products = await prisma.product.findMany({
      where: {
        id: { in: wanted.map((item) => item.productId) },
        status: 'ACTIVE',
        canBeSold: true,
        availableOnline: true,
      },
      select: {
        id: true,
        name: true,
        sku: true,
        unit: true,
        price: true,
        currency: true,
        quantity: true,
        allowBackorders: true,
      },
    });

    const byId = new Map(products.map((product) => [product.id, product] as const));

    const problems: string[] = [];
    const lines = wanted.map((item, index) => {
      const product = byId.get(item.productId);
      if (!product) {
        problems.push('One of the products is no longer available online.');
        return null;
      }
      if (!product.allowBackorders && item.quantity > product.quantity) {
        problems.push(
          `${product.name}: only ${product.quantity} ${product.unit} left in stock.`
        );
      }
      const unitPrice = Number(product.price);
      return {
        productId: product.id,
        name: product.name,
        sku: product.sku,
        unit: product.unit,
        quantity: item.quantity,
        unitPrice,
        subtotal: unitPrice * item.quantity,
        position: index,
      };
    });

    if (problems.length) {
      res.status(400).json({ message: problems.join(' ') });
      return;
    }

    const rows = lines.filter(Boolean) as NonNullable<(typeof lines)[number]>[];
    const subtotal = rows.reduce((sum, row) => sum + row.subtotal, 0);

    const order = await prisma.order.create({
      data: {
        reference: orderReference(),
        customerId: req.customer!.id,
        subtotal,
        totalAmount: subtotal,
        currency: products[0]?.currency ?? 'TZS',
        fulfilment,
        deliveryName: String(req.body?.deliveryName ?? '').trim() || req.customer!.name,
        deliveryPhone: String(req.body?.deliveryPhone ?? '').trim() || req.customer!.phone || null,
        deliveryAddress,
        notes: String(req.body?.notes ?? '').trim() || null,
        items: { create: rows },
      },
      include: ORDER_INCLUDE,
    });

    res.status(201).json(toPortalOrder(order));
  } catch (error) {
    console.error('[customer-portal] order failed:', error);
    res.status(500).json({ message: 'Could not place the order right now. Please try again.' });
  }
});

// GET /api/customer-portal/orders
router.get('/orders', async (req: CustomerRequest, res: Response): Promise<void> => {
  try {
    const orders = await prisma.order.findMany({
      where: { customerId: req.customer!.id },
      include: ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json(orders.map(toPortalOrder));
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/customer-portal/orders/:id
router.get('/orders/:id', async (req: CustomerRequest, res: Response): Promise<void> => {
  try {
    const order = await prisma.order.findFirst({
      where: { id: String(req.params.id), customerId: req.customer!.id },
      include: ORDER_INCLUDE,
    });
    if (!order) {
      res.status(404).json({ message: 'Order not found' });
      return;
    }
    res.json(toPortalOrder(order));
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/customer-portal/orders/:id/cancel — only while it is still pending
router.post('/orders/:id/cancel', async (req: CustomerRequest, res: Response): Promise<void> => {
  try {
    const order = await prisma.order.findFirst({
      where: { id: String(req.params.id), customerId: req.customer!.id },
      select: { id: true, status: true },
    });

    if (!order) {
      res.status(404).json({ message: 'Order not found' });
      return;
    }
    if (order.status !== 'PENDING') {
      res.status(400).json({
        message: 'This order is already being prepared. Call us if you need to change it.',
      });
      return;
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { status: 'CANCELLED' },
      include: ORDER_INCLUDE,
    });
    res.json(toPortalOrder(updated));
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
