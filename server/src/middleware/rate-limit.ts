import { Request, Response, NextFunction } from 'express';

/**
 * Small in-memory limiter for unauthenticated endpoints (login, password reset).
 * It is per function instance, which is the right trade-off here: it stops
 * scripted guessing against a single instance without adding a Redis dependency.
 */

interface Entry {
  count: number;
  resetAt: number;
}

interface Options {
  windowMs?: number;
  max?: number;
  message?: string;
  /** Extra key material, e.g. the submitted email, to avoid one NAT blocking many users. */
  key?: (req: Request) => string | undefined;
}

export interface RateLimiter {
  (req: Request, res: Response, next: NextFunction): void;
  /**
   * Clears the counter for this request's key.
   *
   * Sign-in only counts *failed* attempts: a successful login calls this, so
   * ordinary day-to-day use can never accumulate into a lockout.
   */
  reset: (req: Request) => void;
}

export function rateLimit({
  windowMs = 15 * 60_000,
  max = 10,
  message = 'Too many attempts. Please wait a few minutes and try again.',
  key,
}: Options = {}): RateLimiter {
  const hits = new Map<string, Entry>();

  const entryKeyFor = (req: Request): string => {
    const identity = key?.(req)?.trim().toLowerCase() || req.ip || 'unknown';
    return `${req.baseUrl}${req.path}|${identity}`;
  };

  const limiter = ((req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const entryKey = entryKeyFor(req);
    const entry = hits.get(entryKey);

    if (!entry || entry.resetAt <= now) {
      hits.set(entryKey, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    entry.count += 1;

    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      res.status(429).json({ message });
      return;
    }

    // Keep the map from growing without bound on a long-lived instance.
    if (hits.size > 5000) {
      for (const [storedKey, stored] of hits) {
        if (stored.resetAt <= now) hits.delete(storedKey);
      }
    }

    next();
  }) as RateLimiter;

  limiter.reset = (req: Request): void => {
    hits.delete(entryKeyFor(req));
  };

  return limiter;
}
