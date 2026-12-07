import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { body, validationResult } from 'express-validator';
import prisma from '../lib/prisma';
import { customerAuthenticate, CustomerRequest } from '../middleware/customer-auth.middleware';
import { rateLimit } from '../middleware/rate-limit';
import { sendMail } from '../lib/mailer';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: 10,
  message: 'Too many sign-in attempts. Try again in a few minutes.',
  key: (req) => (typeof req.body?.email === 'string' ? req.body.email : undefined),
});

const resetLimiter = rateLimit({
  windowMs: 60 * 60_000,
  max: 5,
  message: 'Too many password reset requests. Try again later.',
  key: (req) => (typeof req.body?.email === 'string' ? req.body.email : undefined),
});

const appUrl = () => (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, '');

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
  loginLimiter,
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

// POST /api/customer-auth/forgot-password
router.post(
  '/forgot-password',
  resetLimiter,
  [body('email').isEmail().normalizeEmail()],
  async (req: Request, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }

    const email = String(req.body.email);

    try {
      const customer = await prisma.customer.findUnique({
        where: { email },
        select: { id: true, name: true, email: true, passwordHash: true },
      });

      if (customer?.email && customer.passwordHash) {
        const token = jwt.sign(
          { id: customer.id, purpose: 'customer-password-reset' },
          process.env.JWT_SECRET as string,
          { expiresIn: '30m' }
        );
        const link = `${appUrl()}/portal/reset-password?token=${encodeURIComponent(token)}`;

        await sendMail({
          to: customer.email,
          subject: 'Reset your Midrock customer password',
          text: `Hello ${customer.name}, reset your password within 30 minutes: ${link}`,
          html: `
            <p>Hello ${customer.name},</p>
            <p>Someone requested a password reset for your Midrock customer account.</p>
            <p><a href="${link}">Reset your password</a> — the link expires in 30 minutes.</p>
            <p>If this wasn't you, ignore this email and your password stays the same.</p>
          `,
        });
      }
    } catch (error) {
      console.error('[customer-auth] forgot-password failed:', error);
    }

    res.json({ message: 'If that email has an account, a reset link is on its way.' });
  }
);

// POST /api/customer-auth/reset-password
router.post(
  '/reset-password',
  resetLimiter,
  [body('token').notEmpty(), body('password').isLength({ min: 6 }).withMessage('Use at least 6 characters')],
  async (req: Request, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }

    try {
      const payload = jwt.verify(String(req.body.token), process.env.JWT_SECRET as string) as {
        id?: string;
        purpose?: string;
      };

      if (!payload.id || payload.purpose !== 'customer-password-reset') {
        res.status(400).json({ message: 'This reset link is not valid for customer accounts' });
        return;
      }

      await prisma.customer.update({
        where: { id: payload.id },
        data: { passwordHash: await bcrypt.hash(String(req.body.password), 12) },
      });

      res.json({ message: 'Password updated. You can sign in now.' });
    } catch {
      res.status(400).json({ message: 'This reset link is invalid or has expired.' });
    }
  }
);

// GET /api/customer-auth/me
router.get('/me', customerAuthenticate, (req: CustomerRequest, res: Response): void => {
  res.json(req.customer);
});

export default router;
