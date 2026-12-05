import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { body, validationResult } from 'express-validator';
import prisma from '../lib/prisma';
import { customerAuthenticate, CustomerRequest } from '../middleware/customer-auth.middleware';

const router = Router();

const CUSTOMER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  address: true,
  isApproved: true,
  createdAt: true,
} as const;

const signToken = (customer: { id: string; email: string | null }) =>
  jwt.sign(
    { id: customer.id, email: customer.email, type: 'customer' },
    process.env.JWT_SECRET as string,
    { expiresIn: '7d' }
  );

const clean = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

// POST /api/customer-auth/register
// Self-registration creates a pending customer record. Staff approval happens
// from the admin Customers page before the account can log in.
router.post(
  '/register',
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').isEmail().normalizeEmail(),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  ],
  async (req: Request, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }

    const email = String(req.body.email).toLowerCase();
    const passwordHash = await bcrypt.hash(String(req.body.password), 12);

    try {
      const [existingCustomer, existingStaff] = await Promise.all([
        prisma.customer.findUnique({ where: { email }, select: { id: true } }),
        prisma.user.findUnique({ where: { email }, select: { id: true } }),
      ]);

      if (existingCustomer || existingStaff) {
        res.status(409).json({ message: 'An account with this email already exists' });
        return;
      }

      await prisma.customer.create({
        data: {
          name: String(req.body.name).trim(),
          email,
          phone: clean(req.body.phone),
          address: clean(req.body.address),
          passwordHash,
          isApproved: false,
        },
      });

      res.status(201).json({
        message: 'Registration received. Please wait for staff approval before signing in.',
      });
    } catch {
      res.status(500).json({ message: 'Server error' });
    }
  }
);

// POST /api/customer-auth/login
router.post(
  '/login',
  [body('email').isEmail().normalizeEmail(), body('password').notEmpty()],
  async (req: Request, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }

    const email = String(req.body.email).toLowerCase();

    try {
      const customer = await prisma.customer.findUnique({
        where: { email },
        select: { ...CUSTOMER_SELECT, passwordHash: true },
      });

      if (!customer || !customer.passwordHash) {
        res.status(401).json({ message: 'Invalid credentials' });
        return;
      }

      const valid = await bcrypt.compare(String(req.body.password), customer.passwordHash);
      if (!valid) {
        res.status(401).json({ message: 'Invalid credentials' });
        return;
      }

      if (!customer.isApproved) {
        res.status(403).json({ message: 'Your account is still awaiting staff approval' });
        return;
      }

      await prisma.customer.update({
        where: { id: customer.id },
        data: { lastLoginAt: new Date() },
      });

      const { passwordHash: _passwordHash, ...safeCustomer } = customer;
      res.json({ token: signToken(customer), customer: safeCustomer });
    } catch {
      res.status(500).json({ message: 'Server error' });
    }
  }
);

// GET /api/customer-auth/me
router.get('/me', customerAuthenticate, (req: CustomerRequest, res: Response): void => {
  res.json(req.customer);
});

export default router;
