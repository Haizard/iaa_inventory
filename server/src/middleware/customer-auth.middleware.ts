import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma';

export interface CustomerAuth {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  isApproved: boolean;
}

export interface CustomerRequest extends Request {
  customer?: CustomerAuth;
}

/**
 * Authenticates a customer-portal token. Staff tokens are intentionally
 * rejected: portal routes must only ever expose the signed-in customer's own
 * documents, never the whole invoice table.
 */
export const customerAuthenticate = async (
  req: CustomerRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ message: 'No token provided' });
    return;
  }

  try {
    const decoded = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET as string) as {
      id?: string;
      type?: string;
    };

    if (decoded.type !== 'customer' || !decoded.id) {
      res.status(401).json({ message: 'Invalid customer token' });
      return;
    }

    const customer = await prisma.customer.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        address: true,
        isApproved: true,
      },
    });

    if (!customer || !customer.isApproved) {
      res.status(401).json({ message: 'Account not found or not approved' });
      return;
    }

    req.customer = customer;
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
};
