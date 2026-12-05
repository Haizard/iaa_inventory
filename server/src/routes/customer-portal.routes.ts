import { Router, Response } from 'express';
import { Prisma, InvoiceStatus } from '@prisma/client';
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

export default router;
