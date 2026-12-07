import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { body, validationResult } from 'express-validator';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth.middleware';
import { rateLimit } from '../middleware/rate-limit';
import { mailConfigured, sendMail } from '../lib/mailer';

const router = Router();

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  role: {
    select: {
      id: true,
      name: true,
      description: true,
      permissions: true,
      isSystem: true,
    },
  },
} as const;

const signToken = (user: { id: string; email: string }) =>
  jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET as string, {
    expiresIn: '7d',
  });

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

function appUrl(): string {
  return (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, '');
}

// POST /api/auth/register
// Self-registration is disabled: accounts are created by an administrator so
// that every account is attached to a deliberate role.
router.post('/register', (_req: Request, res: Response): void => {
  res.status(403).json({
    message: 'Self-registration is disabled. Ask an administrator to create your account.',
  });
});

// POST /api/auth/login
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

    const { email, password } = req.body;

    try {
      const user = await prisma.user.findUnique({
        where: { email },
        select: { ...USER_SELECT, password: true },
      });
      if (!user) {
        res.status(401).json({ message: 'Invalid credentials' });
        return;
      }

      const valid = await bcrypt.compare(password, user.password);
      if (!valid) {
        res.status(401).json({ message: 'Invalid credentials' });
        return;
      }

      res.json({
        token: signToken(user),
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          createdAt: user.createdAt,
          role: user.role,
        },
      });
    } catch {
      res.status(500).json({ message: 'Server error' });
    }
  }
);

// POST /api/auth/forgot-password
// Always answers with the same message so the endpoint cannot be used to probe
// which addresses have accounts.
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
      const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true } });

      if (user) {
        const token = jwt.sign(
          { id: user.id, purpose: 'password-reset' },
          process.env.JWT_SECRET as string,
          { expiresIn: '30m' }
        );
        const link = `${appUrl()}/admin/reset-password?token=${encodeURIComponent(token)}`;

        await sendMail({
          to: user.email,
          subject: 'Reset your Midrock staff password',
          text: `Hello ${user.name}, reset your password within 30 minutes: ${link}`,
          html: `
            <p>Hello ${user.name},</p>
            <p>Someone requested a password reset for your Midrock staff account.</p>
            <p><a href="${link}">Reset your password</a> — the link expires in 30 minutes.</p>
            <p>If this wasn't you, ignore this email and your password stays the same.</p>
          `,
        });
      }
    } catch (error) {
      console.error('[auth] forgot-password failed:', error);
    }

    res.json({ message: 'If that email has an account, a reset link is on its way.' });
  }
);

// POST /api/auth/reset-password
router.post(
  '/reset-password',
  resetLimiter,
  [body('token').notEmpty(), body('password').isLength({ min: 8 }).withMessage('Use at least 8 characters')],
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

      if (!payload.id || payload.purpose !== 'password-reset') {
        res.status(400).json({ message: 'This reset link is not valid for passwords' });
        return;
      }

      await prisma.user.update({
        where: { id: payload.id },
        data: { password: await bcrypt.hash(String(req.body.password), 10) },
      });

      res.json({ message: 'Password updated. You can sign in now.' });
    } catch {
      res.status(400).json({ message: 'This reset link is invalid or has expired.' });
    }
  }
);

// GET /api/auth/me — refreshed on navigation so permission changes apply live
router.get('/me', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user?.id },
      select: USER_SELECT,
    });
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    res.json(user);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

export { mailConfigured };
export default router;
