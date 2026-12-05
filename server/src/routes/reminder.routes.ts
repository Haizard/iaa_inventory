import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, requirePermission, AuthRequest } from '../middleware/auth.middleware';
import { buildReminderMessage, daysUntil } from '../lib/reminders';

const router = Router();
router.use(authenticate);

function whatsappLink(phone: string | null, message: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8) return null;
  const international = digits.startsWith('0') ? `255${digits.slice(1)}` : digits;
  return `https://wa.me/${international}?text=${encodeURIComponent(message)}`;
}

// POST /api/reminders/invoices/:id/whatsapp
// Records the reminder and returns a prefilled WhatsApp link for staff to open.
router.post(
  '/invoices/:id/whatsapp',
  requirePermission('invoices.edit'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const invoice = await prisma.invoice.findUnique({
        where: { id: String(req.params.id) },
        select: {
          id: true,
          number: true,
          type: true,
          status: true,
          customerId: true,
          customerName: true,
          customerPhone: true,
          currency: true,
          totalAmount: true,
          amountPaid: true,
          dueDate: true,
          validUntil: true,
        },
      });

      if (!invoice) {
        res.status(404).json({ message: 'Document not found' });
        return;
      }
      if (invoice.status !== 'ISSUED') {
        res.status(409).json({ message: 'Only issued documents can be reminded' });
        return;
      }

      const message = buildReminderMessage(invoice, 'MANUAL');
      const url = whatsappLink(invoice.customerPhone, message);
      if (!url) {
        res.status(400).json({ message: 'This customer has no WhatsApp/phone number on file' });
        return;
      }

      await prisma.paymentReminder.create({
        data: {
          invoiceId: invoice.id,
          customerId: invoice.customerId,
          channel: 'WHATSAPP',
          message,
          createdById: req.user!.id,
        },
      });

      res.json({ message, url, phone: invoice.customerPhone });
    } catch {
      res.status(500).json({ message: 'Server error' });
    }
  }
);

// GET /api/reminders/invoices/:id
router.get(
  '/invoices/:id',
  requirePermission('invoices.read'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const reminders = await prisma.paymentReminder.findMany({
        where: { invoiceId: String(req.params.id) },
        orderBy: { sentAt: 'desc' },
        select: {
          id: true,
          channel: true,
          message: true,
          sentAt: true,
          createdBy: { select: { id: true, name: true } },
        },
      });
      res.json(reminders);
    } catch {
      res.status(500).json({ message: 'Server error' });
    }
  }
);

export default router;

export const cronRouter = Router();

// GET/POST /api/cron/payment-reminders
// Vercel Cron calls GET with Authorization: Bearer $CRON_SECRET.
const runCron = async (_req: Request, res: Response): Promise<void> => {
  const secret = process.env.CRON_SECRET;
  const header = _req.headers.authorization;
  if (!secret || header !== `Bearer ${secret}`) {
    res.status(401).json({ message: 'Unauthorized' });
    return;
  }

  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const horizon = new Date(Date.now() + 7 * 86_400_000);

    const invoices = await prisma.invoice.findMany({
      where: {
        type: 'INVOICE',
        status: 'ISSUED',
        OR: [
          { dueDate: { lte: horizon } },
          { validUntil: { lte: horizon } },
        ],
      },
      select: {
        id: true,
        number: true,
        type: true,
        status: true,
        customerId: true,
        customerName: true,
        currency: true,
        totalAmount: true,
        amountPaid: true,
        dueDate: true,
        validUntil: true,
      },
    });

    let created = 0;
    let skipped = 0;

    for (const invoice of invoices) {
      const days = daysUntil(invoice.dueDate ?? invoice.validUntil);
      if (days === null || days > 7) {
        skipped += 1;
        continue;
      }

      const alreadySent = await prisma.paymentReminder.count({
        where: {
          invoiceId: invoice.id,
          channel: 'IN_APP',
          sentAt: { gte: startOfToday },
        },
      });
      if (alreadySent > 0) {
        skipped += 1;
        continue;
      }

      const reason = days < 0 ? 'OVERDUE' : 'DUE_SOON';
      await prisma.paymentReminder.create({
        data: {
          invoiceId: invoice.id,
          customerId: invoice.customerId,
          channel: 'IN_APP',
          message: buildReminderMessage(invoice, reason),
        },
      });
      created += 1;
    }

    res.json({ processed: invoices.length, created, skipped });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
};

cronRouter.get('/', runCron);
cronRouter.post('/', runCron);
