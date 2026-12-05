import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { body, validationResult } from 'express-validator';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth.middleware';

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

export default router;
