import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { body, validationResult } from 'express-validator';
import prisma from '../lib/prisma';
import { authenticate, requirePermission, AuthRequest } from '../middleware/auth.middleware';
import { ROLE_MANAGEMENT_PERMISSIONS } from '../lib/permissions';

const router = Router();
router.use(authenticate);

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  role: {
    select: { id: true, name: true, description: true, isSystem: true, permissions: true },
  },
} as const;

/**
 * True when moving/deleting this user would leave nobody able to manage roles.
 * The system administrator role itself is locked, but an admin could still
 * move the last custom role-manager away, so we guard it here.
 */
async function wouldRemoveLastRoleManager(userId: string, nextRoleId?: string): Promise<boolean> {
  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { roleId: true, role: { select: { permissions: true } } },
  });
  const managesRoles = (permissions: string[]) =>
    ROLE_MANAGEMENT_PERMISSIONS.some((key) => permissions.includes(key));

  if (!target) return false;
  if (!managesRoles(target.role.permissions)) return false;
  if (nextRoleId && nextRoleId === target.roleId) return false;

  if (nextRoleId) {
    const nextRole = await prisma.role.findUnique({
      where: { id: nextRoleId },
      select: { permissions: true },
    });
    if (nextRole && managesRoles(nextRole.permissions)) return false;
  }

  const others = await prisma.user.count({
    where: {
      id: { not: userId },
      role: { permissions: { hasSome: ROLE_MANAGEMENT_PERMISSIONS } },
    },
  });
  return others === 0;
}

// GET /api/users
router.get('/', requirePermission('users.read'), async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const users = await prisma.user.findMany({
      select: USER_SELECT,
      orderBy: { createdAt: 'desc' },
    });
    res.json(users);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/users
router.post(
  '/',
  requirePermission('users.create'),
  [
    body('name').notEmpty().trim(),
    body('email').isEmail().normalizeEmail(),
    body('password').isLength({ min: 6 }),
    body('roleId').isString().notEmpty(),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }

    try {
      const existing = await prisma.user.findUnique({ where: { email: req.body.email } });
      if (existing) {
        res.status(409).json({ message: 'Email already in use' });
        return;
      }

      const role = await prisma.role.findUnique({ where: { id: req.body.roleId } });
      if (!role) {
        res.status(400).json({ message: 'Unknown role' });
        return;
      }

      const hashed = await bcrypt.hash(req.body.password, 12);
      const user = await prisma.user.create({
        data: {
          name: req.body.name,
          email: req.body.email,
          password: hashed,
          roleId: role.id,
        },
        select: USER_SELECT,
      });
      res.status(201).json(user);
    } catch {
      res.status(500).json({ message: 'Server error' });
    }
  }
);

// PUT /api/users/:id
router.put('/:id', requirePermission('users.edit'), async (req: AuthRequest, res: Response): Promise<void> => {
  const id = String(req.params.id);
  const { name, roleId, password } = req.body ?? {};

  try {
    const existing = await prisma.user.findUnique({ where: { id }, select: { id: true } });
    if (!existing) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
      res.status(400).json({ message: 'Name is required' });
      return;
    }

    if (roleId !== undefined) {
      if (typeof roleId !== 'string' || !roleId) {
        res.status(400).json({ message: 'Invalid role' });
        return;
      }
      if (id === req.user?.id) {
        res.status(400).json({ message: 'You cannot change your own role' });
        return;
      }
      const role = await prisma.role.findUnique({ where: { id: roleId } });
      if (!role) {
        res.status(400).json({ message: 'Unknown role' });
        return;
      }
      if (await wouldRemoveLastRoleManager(id, roleId)) {
        res.status(400).json({
          message: 'At least one user must keep a role that can manage roles',
        });
        return;
      }
    }

    const data: { name?: string; roleId?: string; password?: string } = {};
    if (typeof name === 'string') data.name = name.trim();
    if (typeof roleId === 'string') data.roleId = roleId;
    if (typeof password === 'string' && password.length > 0) {
      if (password.length < 6) {
        res.status(400).json({ message: 'Password must be at least 6 characters' });
        return;
      }
      data.password = await bcrypt.hash(password, 12);
    }

    const user = await prisma.user.update({
      where: { id },
      data,
      select: USER_SELECT,
    });
    res.json(user);
  } catch (err: any) {
    if (err.code === 'P2025') {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/users/:id
router.delete('/:id', requirePermission('users.delete'), async (req: AuthRequest, res: Response): Promise<void> => {
  const id = String(req.params.id);

  if (req.user?.id === id) {
    res.status(400).json({ message: 'Cannot delete your own account' });
    return;
  }

  try {
    if (await wouldRemoveLastRoleManager(id)) {
      res.status(400).json({
        message: 'At least one user must keep a role that can manage roles',
      });
      return;
    }

    await prisma.user.delete({ where: { id } });
    res.json({ message: 'User deleted' });
  } catch (err: any) {
    if (err.code === 'P2025') {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    if (err.code === 'P2003') {
      res.status(409).json({
        message:
          'This user has sales, purchases or invoices on record and cannot be deleted. Reassign the account instead.',
      });
      return;
    }
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
