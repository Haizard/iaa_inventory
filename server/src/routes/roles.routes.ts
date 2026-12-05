import { Router, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, requirePermission, requireAnyPermission, AuthRequest } from '../middleware/auth.middleware';
import {
  ALL_PERMISSIONS,
  PERMISSION_GROUPS,
  PERMISSION_DEPENDENCIES,
  ROLE_MANAGEMENT_PERMISSIONS,
  normalizePermissions,
  canManageRoles,
} from '../lib/permissions';

const router = Router();
router.use(authenticate);

const ROLE_SELECT = {
  id: true,
  name: true,
  description: true,
  permissions: true,
  isSystem: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { users: true } },
} as const;

function parseName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  if (name.length < 2 || name.length > 40) return null;
  return name;
}

function parsePermissions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return normalizePermissions(value.filter((item): item is string => typeof item === 'string'));
}

// GET /api/roles/permissions — the checklist an admin edits
router.get('/permissions', requirePermission('roles.read'), (_req, res: Response): void => {
  res.json({
    groups: PERMISSION_GROUPS,
    dependencies: PERMISSION_DEPENDENCIES,
    all: ALL_PERMISSIONS,
  });
});

// GET /api/roles — used by the roles screen and by the user form
router.get(
  '/',
  requireAnyPermission(['roles.read', 'users.read', 'settings.manage']),
  async (_req, res: Response): Promise<void> => {
    try {
      const roles = await prisma.role.findMany({
        select: ROLE_SELECT,
        orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
      });
      res.json(roles);
    } catch {
      res.status(500).json({ message: 'Server error' });
    }
  }
);

// POST /api/roles
router.post(
  '/',
  requirePermission('roles.create'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    const name = parseName(req.body?.name);
    if (!name) {
      res.status(400).json({ message: 'Role name must be between 2 and 40 characters' });
      return;
    }

    try {
      const existing = await prisma.role.findUnique({ where: { name } });
      if (existing) {
        res.status(409).json({ message: 'A role with that name already exists' });
        return;
      }

      const role = await prisma.role.create({
        data: {
          name,
          description:
            typeof req.body?.description === 'string' ? req.body.description.trim() || null : null,
          permissions: parsePermissions(req.body?.permissions),
        },
        select: ROLE_SELECT,
      });
      res.status(201).json(role);
    } catch {
      res.status(500).json({ message: 'Server error' });
    }
  }
);

// PUT /api/roles/:id
router.put(
  '/:id',
  requirePermission('roles.edit'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    const id = String(req.params.id);

    try {
      const existing = await prisma.role.findUnique({
        where: { id },
        select: { id: true, isSystem: true, permissions: true, _count: { select: { users: true } } },
      });

      if (!existing) {
        res.status(404).json({ message: 'Role not found' });
        return;
      }
      if (existing.isSystem) {
        res.status(403).json({ message: 'The Administrator role is locked and cannot be edited' });
        return;
      }

      const data: { name?: string; description?: string | null; permissions?: string[] } = {};

      if (req.body?.name !== undefined) {
        const name = parseName(req.body.name);
        if (!name) {
          res.status(400).json({ message: 'Role name must be between 2 and 40 characters' });
          return;
        }
        const clash = await prisma.role.findFirst({ where: { name, id: { not: id } } });
        if (clash) {
          res.status(409).json({ message: 'A role with that name already exists' });
          return;
        }
        data.name = name;
      }

      if (req.body?.description !== undefined) {
        data.description =
          typeof req.body.description === 'string' ? req.body.description.trim() || null : null;
      }

      if (req.body?.permissions !== undefined) {
        const permissions = parsePermissions(req.body.permissions);
        data.permissions = permissions;

        // If this role currently holds role-management access and the new set
        // drops it, make sure another role still covers it for at least one user.
        if (
          canManageRoles(existing.permissions) &&
          !canManageRoles(permissions) &&
          existing._count.users > 0
        ) {
          const coverage = await prisma.user.count({
            where: {
              roleId: { not: id },
              role: { permissions: { hasSome: ROLE_MANAGEMENT_PERMISSIONS } },
            },
          });
          if (coverage === 0) {
            res.status(400).json({
              message:
                'At least one role that can create, edit or delete roles must remain assigned to a user. Assign another role first.',
            });
            return;
          }
        }
      }

      const role = await prisma.role.update({ where: { id }, data, select: ROLE_SELECT });
      res.json(role);
    } catch {
      res.status(500).json({ message: 'Server error' });
    }
  }
);

// DELETE /api/roles/:id
router.delete(
  '/:id',
  requirePermission('roles.delete'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    const id = String(req.params.id);

    try {
      const existing = await prisma.role.findUnique({
        where: { id },
        select: { isSystem: true, _count: { select: { users: true } } },
      });

      if (!existing) {
        res.status(404).json({ message: 'Role not found' });
        return;
      }
      if (existing.isSystem) {
        res.status(403).json({ message: 'The Administrator role is locked and cannot be deleted' });
        return;
      }
      if (existing._count.users > 0) {
        res.status(400).json({
          message: `This role is assigned to ${existing._count.users} user(s). Reassign them first.`,
        });
        return;
      }

      await prisma.role.delete({ where: { id } });
      res.json({ message: 'Role deleted' });
    } catch {
      res.status(500).json({ message: 'Server error' });
    }
  }
);

export default router;
