import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { body, validationResult } from 'express-validator';
import prisma from '../lib/prisma';
import { authenticate, requireModule, AuthRequest } from '../middleware/auth.middleware';

const router = Router();
router.use(authenticate);
router.use(requireModule('customers'));

const CUSTOMER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  address: true,
  isApproved: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

const clean = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const sanitizeCustomer = (customer: any) => {
  const { passwordHash: _passwordHash, ...safe } = customer;
  return { ...safe, hasPortalAccount: Boolean(_passwordHash) };
};

// GET /api/customers
router.get('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { search } = req.query;
    const customers = await prisma.customer.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: String(search), mode: 'insensitive' } },
              { email: { contains: String(search), mode: 'insensitive' } },
              { phone: { contains: String(search), mode: 'insensitive' } },
            ],
          }
        : undefined,
      select: { ...CUSTOMER_SELECT, passwordHash: true, _count: { select: { sales: true, invoices: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(customers.map(sanitizeCustomer));
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/customers/:id
router.get('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const customer = await prisma.customer.findUnique({
      where: { id: String(req.params.id) },
      select: {
        ...CUSTOMER_SELECT,
        passwordHash: true,
        sales: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            invoiceNo: true,
            totalAmount: true,
            status: true,
            createdAt: true,
          },
        },
        _count: { select: { sales: true, invoices: true } },
      },
    });
    if (!customer) {
      res.status(404).json({ message: 'Customer not found' });
      return;
    }
    res.json(sanitizeCustomer(customer));
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/customers
router.post(
  '/',
  [
    body('name').notEmpty().trim(),
    body('email').optional({ nullable: true }).isEmail(),
    body('password').optional({ nullable: true }).isLength({ min: 6 }),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }

    const email = clean(req.body.email)?.toLowerCase() ?? null;
    const password = clean(req.body.password);
    if (password && !email) {
      res.status(400).json({ message: 'An email is required to create a login account' });
      return;
    }

    try {
      const customer = await prisma.customer.create({
        data: {
          name: String(req.body.name).trim(),
          email,
          phone: clean(req.body.phone),
          address: clean(req.body.address),
          passwordHash: password ? await bcrypt.hash(password, 12) : null,
          isApproved: password ? Boolean(req.body.isApproved) : false,
        },
        select: { ...CUSTOMER_SELECT, passwordHash: true },
      });
      res.status(201).json(sanitizeCustomer(customer));
    } catch (err: any) {
      if (err.code === 'P2002') {
        res.status(409).json({ message: 'Email already in use' });
        return;
      }
      res.status(500).json({ message: 'Server error' });
    }
  }
);

// PUT /api/customers/:id
router.put(
  '/:id',
  [body('email').optional({ nullable: true }).isEmail(), body('password').optional({ nullable: true }).isLength({ min: 6 })],
  async (req: AuthRequest, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }

    const email = clean(req.body.email)?.toLowerCase() ?? null;
    const password = clean(req.body.password);
    if (password && !email) {
      res.status(400).json({ message: 'An email is required for a login account' });
      return;
    }

    try {
      const data: Record<string, unknown> = {
        name: req.body.name,
        email,
        phone: clean(req.body.phone),
        address: clean(req.body.address),
      };
      if (password) data.passwordHash = await bcrypt.hash(password, 12);
      if (typeof req.body.isApproved === 'boolean') data.isApproved = req.body.isApproved;

      const customer = await prisma.customer.update({
        where: { id: String(req.params.id) },
        data: data as never,
        select: { ...CUSTOMER_SELECT, passwordHash: true },
      });
      res.json(sanitizeCustomer(customer));
    } catch (err: any) {
      if (err.code === 'P2025') {
        res.status(404).json({ message: 'Customer not found' });
        return;
      }
      if (err.code === 'P2002') {
        res.status(409).json({ message: 'Email already in use' });
        return;
      }
      res.status(500).json({ message: 'Server error' });
    }
  }
);

// DELETE /api/customers/:id
router.delete('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    await prisma.customer.delete({ where: { id: String(req.params.id) } });
    res.json({ message: 'Customer deleted' });
  } catch (err: any) {
    if (err.code === 'P2025') {
      res.status(404).json({ message: 'Customer not found' });
      return;
    }
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
