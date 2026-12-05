import { Router, Response } from 'express';
import { Prisma, InvoiceType, InvoiceStatus } from '@prisma/client';
import prisma from '../lib/prisma';
import { authenticate, requirePermission, AuthRequest } from '../middleware/auth.middleware';

const router = Router();
router.use(authenticate);

class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const INVOICE_INCLUDE = {
  customer: { select: { id: true, name: true, email: true, phone: true, address: true } },
  createdBy: { select: { id: true, name: true } },
  convertedFrom: { select: { id: true, number: true } },
  convertedTo: { select: { id: true, number: true, status: true } },
  items: {
    orderBy: { position: 'asc' as const },
    include: { product: { select: { id: true, name: true, sku: true, unit: true } } },
  },
} as const;

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

function parseDate(value: unknown): Date | null {
  if (value === undefined || value === null || value === '') return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

interface ItemRow {
  productId: string | null;
  name: string;
  description: string | null;
  quantity: number;
  unit: string;
  unitPrice: number;
  subtotal: number;
  position: number;
}

/**
 * Validates line items and fills in details from the linked product when the
 * client leaves them blank. Prices always come back as numbers.
 */
async function buildItems(tx: Prisma.TransactionClient, raw: unknown): Promise<ItemRow[]> {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new HttpError(400, 'Add at least one line item');
  }

  const rows: ItemRow[] = [];

  for (const [index, item] of raw.entries()) {
    const source = (item ?? {}) as Record<string, unknown>;
    const productId = text(source.productId);
    let name = text(source.name) ?? '';
    let unit = text(source.unit) ?? 'pcs';
    let unitPriceRaw = source.unitPrice;

    if (productId) {
      const product = await tx.product.findUnique({
        where: { id: productId },
        select: { id: true, name: true, unit: true, price: true, shortDescription: true },
      });
      if (!product) throw new HttpError(400, `Product ${productId} no longer exists`);
      if (!name) name = product.name;
      if (!text(source.unit)) unit = product.unit;
      if (unitPriceRaw === undefined || unitPriceRaw === null || unitPriceRaw === '') {
        unitPriceRaw = product.price;
      }
    }

    const quantity = Number(source.quantity);
    const unitPrice = Number(unitPriceRaw);

    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new HttpError(400, `Line ${index + 1}: quantity must be greater than zero`);
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new HttpError(400, `Line ${index + 1}: unit price must be zero or more`);
    }
    if (!name) {
      throw new HttpError(400, `Line ${index + 1}: enter a description or choose a product`);
    }

    rows.push({
      productId,
      name,
      description: text(source.description),
      quantity: round2(quantity),
      unit,
      unitPrice: round2(unitPrice),
      subtotal: round2(quantity * unitPrice),
      position: index,
    });
  }

  return rows;
}

function computeTotals(
  items: ItemRow[],
  discountInput: unknown,
  taxRateInput: unknown
): { subtotal: number; discountAmount: number; taxRate: number; taxAmount: number; totalAmount: number } {
  const subtotal = round2(items.reduce((sum, item) => sum + item.subtotal, 0));
  const requestedDiscount = Number(discountInput ?? 0);
  const discountAmount = Number.isFinite(requestedDiscount)
    ? round2(Math.min(Math.max(requestedDiscount, 0), subtotal))
    : 0;
  const requestedTax = Number(taxRateInput ?? 0);
  const taxRate = Number.isFinite(requestedTax) ? round2(Math.min(Math.max(requestedTax, 0), 100)) : 0;
  const taxAmount = round2(((subtotal - discountAmount) * taxRate) / 100);
  const totalAmount = round2(subtotal - discountAmount + taxAmount);
  return { subtotal, discountAmount, taxRate, taxAmount, totalAmount };
}

async function customerSnapshot(tx: Prisma.TransactionClient, customerId: unknown) {
  const id = text(customerId);
  if (!id) throw new HttpError(400, 'Choose a customer');
  const customer = await tx.customer.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, phone: true, address: true },
  });
  if (!customer) throw new HttpError(400, 'Customer not found');
  return {
    customerId: customer.id,
    customerName: customer.name,
    customerEmail: customer.email,
    customerPhone: customer.phone,
    customerAddress: customer.address,
  };
}

async function nextNumber(tx: Prisma.TransactionClient, type: InvoiceType): Promise<string> {
  const prefix = type === 'PROFORMA' ? 'PRO' : 'INV';
  const key = `${prefix}-${new Date().getFullYear()}`;
  const counter = await tx.documentCounter.upsert({
    where: { key },
    create: { key, value: 1 },
    update: { value: { increment: 1 } },
  });
  return `${key}-${String(counter.value).padStart(4, '0')}`;
}

function handleError(res: Response, error: unknown): void {
  if (error instanceof HttpError) {
    res.status(error.status).json({ message: error.message });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    res.status(409).json({ message: 'That document number already exists. Please try again.' });
    return;
  }
  res.status(500).json({ message: 'Server error' });
}

// GET /api/invoices/stats
router.get('/stats', requirePermission('invoices.read'), async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const [openProformas, issuedInvoices, draftDocuments, outstanding, paidThisMonth] =
      await Promise.all([
        prisma.invoice.count({
          where: { type: 'PROFORMA', status: { in: ['DRAFT', 'ISSUED'] } },
        }),
        prisma.invoice.count({ where: { type: 'INVOICE', status: 'ISSUED' } }),
        prisma.invoice.count({ where: { status: 'DRAFT' } }),
        prisma.invoice.aggregate({
          where: { type: 'INVOICE', status: 'ISSUED' },
          _sum: { totalAmount: true },
        }),
        prisma.invoice.aggregate({
          where: { type: 'INVOICE', status: 'PAID', paidAt: { gte: startOfMonth } },
          _sum: { amountPaid: true },
        }),
      ]);

    res.json({
      openProformas,
      issuedInvoices,
      draftDocuments,
      outstandingAmount: Number(outstanding._sum.totalAmount ?? 0),
      paidThisMonth: Number(paidThisMonth._sum.amountPaid ?? 0),
    });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/invoices?type=&status=&search=
router.get('/', requirePermission('invoices.read'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const type = req.query.type;
    const status = req.query.status;
    const search = text(req.query.search);

    const where: Prisma.InvoiceWhereInput = {};

    if (type === 'PROFORMA' || type === 'INVOICE') where.type = type;
    if (
      status === 'DRAFT' ||
      status === 'ISSUED' ||
      status === 'PAID' ||
      status === 'CANCELLED' ||
      status === 'CONVERTED'
    ) {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { number: { contains: search, mode: 'insensitive' } },
        { customerName: { contains: search, mode: 'insensitive' } },
        { customerPhone: { contains: search, mode: 'insensitive' } },
      ];
    }

    const invoices = await prisma.invoice.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        createdBy: { select: { id: true, name: true } },
        convertedTo: { select: { id: true, number: true, status: true } },
        convertedFrom: { select: { id: true, number: true } },
        _count: { select: { items: true } },
      },
    });

    res.json(invoices);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/invoices/:id
router.get('/:id', requirePermission('invoices.read'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: String(req.params.id) },
      include: INVOICE_INCLUDE,
    });
    if (!invoice) {
      res.status(404).json({ message: 'Document not found' });
      return;
    }
    res.json(invoice);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/invoices
router.post('/', requirePermission('invoices.create'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const type: InvoiceType | null =
      req.body?.type === 'PROFORMA' ? 'PROFORMA' : req.body?.type === 'INVOICE' ? 'INVOICE' : null;
    if (!type) throw new HttpError(400, 'Choose proforma or invoice');

    const status: InvoiceStatus = req.body?.status === 'ISSUED' ? 'ISSUED' : 'DRAFT';
    const issueDate = parseDate(req.body?.issueDate) ?? new Date();
    const targetDate = parseDate(req.body?.dueDate ?? req.body?.validUntil);

    const invoice = await prisma.$transaction(async (tx) => {
      const customer = await customerSnapshot(tx, req.body?.customerId);
      const items = await buildItems(tx, req.body?.items);
      const totals = computeTotals(items, req.body?.discountAmount, req.body?.taxRate);
      const number = await nextNumber(tx, type);

      return tx.invoice.create({
        data: {
          number,
          type,
          status,
          ...customer,
          issueDate,
          dueDate: type === 'INVOICE' ? targetDate : null,
          validUntil: type === 'PROFORMA' ? targetDate : null,
          currency: 'TZS',
          ...totals,
          notes: text(req.body?.notes),
          terms: text(req.body?.terms),
          createdById: req.user!.id,
          items: { create: items },
        },
        include: INVOICE_INCLUDE,
      });
    });

    res.status(201).json(invoice);
  } catch (error) {
    handleError(res, error);
  }
});

// PUT /api/invoices/:id
router.put('/:id', requirePermission('invoices.edit'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.invoice.findUnique({
      where: { id },
      select: { id: true, type: true, status: true },
    });
    if (!existing) throw new HttpError(404, 'Document not found');
    if (existing.status === 'PAID' || existing.status === 'CANCELLED' || existing.status === 'CONVERTED') {
      throw new HttpError(409, 'This document is locked. Duplicate it instead.');
    }

    if (req.body?.type && req.body.type !== existing.type) {
      throw new HttpError(400, 'The document type cannot be changed');
    }

    const status: InvoiceStatus | undefined =
      req.body?.status === 'DRAFT' || req.body?.status === 'ISSUED' ? req.body.status : undefined;
    const issueDate = parseDate(req.body?.issueDate);
    const targetDate = parseDate(req.body?.dueDate ?? req.body?.validUntil);

    const invoice = await prisma.$transaction(async (tx) => {
      const customer = await customerSnapshot(tx, req.body?.customerId);
      const items = await buildItems(tx, req.body?.items);
      const totals = computeTotals(items, req.body?.discountAmount, req.body?.taxRate);

      await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });

      return tx.invoice.update({
        where: { id },
        data: {
          ...(status ? { status } : {}),
          ...customer,
          ...(issueDate ? { issueDate } : {}),
          dueDate: existing.type === 'INVOICE' ? targetDate : null,
          validUntil: existing.type === 'PROFORMA' ? targetDate : null,
          ...totals,
          notes: text(req.body?.notes),
          terms: text(req.body?.terms),
          items: { create: items },
        },
        include: INVOICE_INCLUDE,
      });
    });

    res.json(invoice);
  } catch (error) {
    handleError(res, error);
  }
});

// PATCH /api/invoices/:id/status
router.patch('/:id/status', requirePermission('invoices.edit'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    const target = req.body?.status as InvoiceStatus | undefined;

    if (!target || !['DRAFT', 'ISSUED', 'PAID', 'CANCELLED'].includes(target)) {
      throw new HttpError(400, 'Choose a valid status');
    }

    const invoice = await prisma.invoice.findUnique({ where: { id } });
    if (!invoice) throw new HttpError(404, 'Document not found');

    if (invoice.status === 'CONVERTED') {
      throw new HttpError(409, 'A converted proforma invoice cannot be changed');
    }
    if (invoice.status === 'PAID' && target !== 'PAID') {
      throw new HttpError(409, 'A paid invoice cannot be reopened');
    }
    if (invoice.status === 'CANCELLED' && target !== 'CANCELLED') {
      throw new HttpError(409, 'A cancelled document cannot be reopened');
    }
    if (target === 'PAID' && invoice.type === 'PROFORMA') {
      throw new HttpError(400, 'A proforma invoice cannot be marked as paid. Convert it first.');
    }
    if (target === 'PAID' && invoice.status === 'CANCELLED') {
      throw new HttpError(409, 'A cancelled document cannot be paid');
    }

    const data: Prisma.InvoiceUpdateInput = { status: target };

    if (target === 'PAID') {
      data.amountPaid = invoice.totalAmount;
      data.paidAt = new Date();
      data.paymentMethod = text(req.body?.paymentMethod) ?? invoice.paymentMethod;
    }

    const updated = await prisma.invoice.update({
      where: { id },
      data,
      include: INVOICE_INCLUDE,
    });

    res.json(updated);
  } catch (error) {
    handleError(res, error);
  }
});

// POST /api/invoices/:id/convert — proforma -> invoice
router.post('/:id/convert', requirePermission('invoices.edit'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);

    const invoice = await prisma.$transaction(async (tx) => {
      const source = await tx.invoice.findUnique({
        where: { id },
        include: { items: { orderBy: { position: 'asc' } } },
      });
      if (!source) throw new HttpError(404, 'Document not found');
      if (source.type !== 'PROFORMA') throw new HttpError(400, 'Only a proforma invoice can be converted');
      if (source.status !== 'DRAFT' && source.status !== 'ISSUED') {
        throw new HttpError(409, 'This proforma invoice can no longer be converted');
      }

      const status: InvoiceStatus = req.body?.status === 'DRAFT' ? 'DRAFT' : 'ISSUED';
      const dueDate = parseDate(req.body?.dueDate) ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      const number = await nextNumber(tx, 'INVOICE');

      const created = await tx.invoice.create({
        data: {
          number,
          type: 'INVOICE',
          status,
          customerId: source.customerId,
          customerName: source.customerName,
          customerEmail: source.customerEmail,
          customerPhone: source.customerPhone,
          customerAddress: source.customerAddress,
          issueDate: new Date(),
          dueDate,
          currency: source.currency,
          subtotal: source.subtotal,
          discountAmount: source.discountAmount,
          taxRate: source.taxRate,
          taxAmount: source.taxAmount,
          totalAmount: source.totalAmount,
          notes: source.notes,
          terms: source.terms,
          createdById: req.user!.id,
          convertedFromId: source.id,
          items: {
            create: source.items.map((item) => ({
              productId: item.productId,
              name: item.name,
              description: item.description,
              quantity: item.quantity,
              unit: item.unit,
              unitPrice: item.unitPrice,
              subtotal: item.subtotal,
              position: item.position,
            })),
          },
        },
        include: INVOICE_INCLUDE,
      });

      await tx.invoice.update({ where: { id: source.id }, data: { status: 'CONVERTED' } });

      return created;
    });

    res.status(201).json(invoice);
  } catch (error) {
    handleError(res, error);
  }
});

// POST /api/invoices/:id/duplicate
router.post('/:id/duplicate', requirePermission('invoices.create'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);

    const copy = await prisma.$transaction(async (tx) => {
      const source = await tx.invoice.findUnique({
        where: { id },
        include: { items: { orderBy: { position: 'asc' } } },
      });
      if (!source) throw new HttpError(404, 'Document not found');

      const number = await nextNumber(tx, source.type);

      return tx.invoice.create({
        data: {
          number,
          type: source.type,
          status: 'DRAFT',
          customerId: source.customerId,
          customerName: source.customerName,
          customerEmail: source.customerEmail,
          customerPhone: source.customerPhone,
          customerAddress: source.customerAddress,
          issueDate: new Date(),
          currency: source.currency,
          subtotal: source.subtotal,
          discountAmount: source.discountAmount,
          taxRate: source.taxRate,
          taxAmount: source.taxAmount,
          totalAmount: source.totalAmount,
          notes: source.notes,
          terms: source.terms,
          createdById: req.user!.id,
          items: {
            create: source.items.map((item) => ({
              productId: item.productId,
              name: item.name,
              description: item.description,
              quantity: item.quantity,
              unit: item.unit,
              unitPrice: item.unitPrice,
              subtotal: item.subtotal,
              position: item.position,
            })),
          },
        },
        include: INVOICE_INCLUDE,
      });
    });

    res.status(201).json(copy);
  } catch (error) {
    handleError(res, error);
  }
});

// DELETE /api/invoices/:id
router.delete('/:id', requirePermission('invoices.delete'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    const invoice = await prisma.invoice.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!invoice) throw new HttpError(404, 'Document not found');
    if (invoice.status === 'ISSUED' || invoice.status === 'PAID' || invoice.status === 'CONVERTED') {
      throw new HttpError(409, 'Cancel the document before deleting it.');
    }

    await prisma.invoice.delete({ where: { id } });
    res.json({ message: 'Document deleted' });
  } catch (error) {
    handleError(res, error);
  }
});

export default router;
