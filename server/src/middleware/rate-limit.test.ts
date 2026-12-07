import { afterEach, describe, expect, it, vi } from 'vitest';
import { rateLimit } from './rate-limit';

function makeReq(options: { ip?: string; email?: string; path?: string } = {}) {
  return {
    ip: options.ip ?? '127.0.0.1',
    baseUrl: '/api/auth',
    path: options.path ?? '/login',
    body: { email: options.email ?? 'admin@inventory.com' },
  } as any;
}

function makeRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined,
    setHeader(name: string, value: string) {
      res.headers[name] = value;
    },
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      res.body = payload;
      return res;
    },
  };
  return res;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('rateLimit', () => {
  it('allows requests up to the limit and then answers 429', () => {
    const limiter = rateLimit({ max: 2, windowMs: 60_000 });
    const req = makeReq();
    const calls: number[] = [];

    const first = makeRes();
    limiter(req, first, () => calls.push(1));
    const second = makeRes();
    limiter(req, second, () => calls.push(1));
    const third = makeRes();
    limiter(req, third, () => calls.push(1));

    expect(calls).toHaveLength(2);
    expect(third.statusCode).toBe(429);
    expect(third.headers['Retry-After']).toBeDefined();
  });

  it('keys on the submitted email so one address cannot lock out another', () => {
    const limiter = rateLimit({ max: 1, windowMs: 60_000, key: (req) => req.body?.email });

    const blocked = makeRes();
    limiter(makeReq({ email: 'a@example.com' }), blocked, () => {});
    const blockedAgain = makeRes();
    limiter(makeReq({ email: 'a@example.com' }), blockedAgain, () => {});
    expect(blockedAgain.statusCode).toBe(429);

    const otherUser = makeRes();
    let allowed = false;
    limiter(makeReq({ email: 'b@example.com' }), otherUser, () => {
      allowed = true;
    });
    expect(allowed).toBe(true);
    expect(otherUser.statusCode).toBe(200);
  });

  it('forgets attempts once the window has passed', () => {
    vi.useFakeTimers();
    const limiter = rateLimit({ max: 1, windowMs: 1_000 });
    const req = makeReq();

    limiter(req, makeRes(), () => {});
    const blocked = makeRes();
    limiter(req, blocked, () => {});
    expect(blocked.statusCode).toBe(429);

    vi.advanceTimersByTime(1_001);

    let allowed = false;
    limiter(req, makeRes(), () => {
      allowed = true;
    });
    expect(allowed).toBe(true);
  });

  it('reset() clears the counter so a successful sign-in never locks the account', () => {
    const limiter = rateLimit({ max: 1, windowMs: 60_000 });
    const req = makeReq();

    limiter(req, makeRes(), () => {});
    const blocked = makeRes();
    limiter(req, blocked, () => {});
    expect(blocked.statusCode).toBe(429);

    limiter.reset(req);

    let allowed = false;
    limiter(req, makeRes(), () => {
      allowed = true;
    });
    expect(allowed).toBe(true);
  });

  it('reset() only clears the key it was given', () => {
    const limiter = rateLimit({ max: 1, windowMs: 60_000, key: (req) => req.body?.email });

    limiter(makeReq({ email: 'a@example.com' }), makeRes(), () => {});
    limiter(makeReq({ email: 'b@example.com' }), makeRes(), () => {});

    limiter.reset(makeReq({ email: 'a@example.com' }));

    let bBlocked = false;
    const b = makeRes();
    limiter(makeReq({ email: 'b@example.com' }), b, () => {});
    bBlocked = b.statusCode === 429;
    expect(bBlocked).toBe(true);
  });
});
