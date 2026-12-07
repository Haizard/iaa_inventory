import { Router, Response } from 'express';
import prisma from '../lib/prisma';
import {
  authenticate,
  requireAnyPermission,
  AuthRequest,
} from '../middleware/auth.middleware';

const router = Router();
router.use(authenticate);

/**
 * The contact inbox is a support queue, so it sits with the people who already
 * talk to customers rather than behind a new permission key.
 */
const canRead = requireAnyPermission(['customers.read', 'sales.read', 'settings.manage']);
const canHandle = requireAnyPermission(['customers.edit', 'sales.edit', 'settings.manage']);

const STATUSES = ['NEW', 'READ', 'RESOLVED'];

const toMessage = (message: any) => ({
  ...message,
  preview:
    message.message.length > 140 ? `${message.message.slice(0, 140).trimEnd()}…` : message.message,
});

// GET /api/contact?status=&search=
router.get('/', canRead, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { status, search } = req.query;

    const where: any = {
      ...(status && String(status) !== 'ALL' ? { status: String(status) } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: String(search), mode: 'insensitive' } },
              { email: { contains: String(search), mode: 'insensitive' } },
              { phone: { contains: String(search), mode: 'insensitive' } },
              { subject: { contains: String(search), mode: 'insensitive' } },
              { message: { contains: String(search), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const messages = await prisma.contactMessage.findMany({
      where,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 300,
    });

    res.json(messages.map(toMessage));
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/contact/summary
router.get('/summary', canRead, async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const grouped = await prisma.contactMessage.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    const counts: Record<string, number> = { NEW: 0, READ: 0, RESOLVED: 0 };
    for (const row of grouped) counts[row.status] = row._count._all;
    res.json({ counts, unread: counts.NEW, total: counts.NEW + counts.READ + counts.RESOLVED });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/contact/:id — mark as read / resolved / new again
router.patch('/:id', canHandle, async (req: AuthRequest, res: Response): Promise<void> => {
  const status = String(req.body?.status ?? '').toUpperCase();

  if (!STATUSES.includes(status)) {
    res.status(400).json({ message: 'Status must be NEW, READ or RESOLVED' });
    return;
  }

  try {
    const message = await prisma.contactMessage.update({
      where: { id: String(req.params.id) },
      data: {
        status,
        handledAt: status === 'RESOLVED' ? new Date() : null,
      },
    });
    res.json(toMessage(message));
  } catch (err: any) {
    if (err?.code === 'P2025') {
      res.status(404).json({ message: 'Message not found' });
      return;
    }
    res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/contact/:id
router.delete('/:id', canHandle, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    await prisma.contactMessage.delete({ where: { id: String(req.params.id) } });
    res.json({ message: 'Message deleted' });
  } catch (err: any) {
    if (err?.code === 'P2025') {
      res.status(404).json({ message: 'Message not found' });
      return;
    }
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
