import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma';

export interface AuthUser {
  id: string;
  email: string;
  roleId: string;
  roleName: string;
  isSystem: boolean;
  permissions: string[];
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

/**
 * Verifies the JWT and loads the user's role (and therefore its permissions)
 * from the database on every request, so permission changes take effect
 * immediately instead of waiting for a new token.
 */
export const authenticate = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ message: 'No token provided' });
    return;
  }

  const token = authHeader.split(' ')[1];

  // Only a bad token is an authentication failure. Everything after this point
  // is infrastructure, and must not be reported as 401 — the client treats 401
  // as "your session is gone" and signs the user out.
  let decoded: { id: string; email: string };
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET as string) as { id: string; email: string };
  } catch {
    res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
    return;
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        email: true,
        role: {
          select: { id: true, name: true, permissions: true, isSystem: true },
        },
      },
    });

    if (!user) {
      res.status(401).json({ message: 'This account no longer exists. Ask an administrator for a new one.' });
      return;
    }

    req.user = {
      id: user.id,
      email: user.email,
      roleId: user.role.id,
      roleName: user.role.name,
      isSystem: user.role.isSystem,
      permissions: user.role.permissions,
    };

    next();
  } catch (error) {
    // A database hiccup must not look like an expired session: the client
    // would drop the token and bounce the user back to the sign-in screen.
    console.error('[auth] could not load the signed-in user:', error);
    res.status(503).json({ message: 'Could not verify your session right now. Please try again.' });
  }
};

export const requirePermission = (permission: string) => (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user?.permissions.includes(permission)) {
    res.status(403).json({ message: `You do not have permission to do this (${permission})` });
    return;
  }
  next();
};

export const requireAnyPermission = (permissions: string[]) => (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!permissions.some((permission) => req.user?.permissions.includes(permission))) {
    res.status(403).json({ message: 'You do not have permission to do this' });
    return;
  }
  next();
};

/**
 * Maps HTTP verbs onto independent CRUD permissions:
 *   GET / HEAD     -> <module>.read
 *   POST           -> <module>.create
 *   PUT / PATCH    -> <module>.edit
 *   DELETE         -> <module>.delete
 */
export const requireModule = (module: string) => (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  const operation =
    req.method === 'GET' || req.method === 'HEAD'
      ? 'read'
      : req.method === 'POST'
        ? 'create'
        : req.method === 'DELETE'
          ? 'delete'
          : 'edit';

  const permission = `${module}.${operation}`;
  if (!req.user?.permissions.includes(permission)) {
    res.status(403).json({ message: `You do not have permission to do this (${permission})` });
    return;
  }
  next();
};
