import { PrismaClient } from '@prisma/client';

/**
 * Environment variables pasted into Vercel sometimes keep the quotes from
 * `.env`, or come from the original malformed Supabase URL (`@//host/:5432`).
 * Prisma rejects those before it even attempts a connection. Normalize the
 * common cases here so a deployment can recover without a code change.
 */
function normalizeDatabaseUrl(value: string | undefined): string | undefined {
  if (!value) return value;

  let normalized = value.trim();

  if (
    (normalized.startsWith('"') && normalized.endsWith('"')) ||
    (normalized.startsWith("'") && normalized.endsWith("'"))
  ) {
    normalized = normalized.slice(1, -1).trim();
  }

  normalized = normalized.replace(/@\/\//g, '@');
  normalized = normalized.replace(/\/\:(\d+)\//g, ':$1/');

  if (!/^postgres(?:ql)?:\/\//i.test(normalized)) {
    normalized = `postgresql://${normalized}`;
  }

  return normalized;
}

/**
 * Supabase's pooler runs in two modes:
 *
 *   - session mode on :5432 — a client holds a server connection for its whole
 *     life, capped at the project's pool size (15 by default).
 *   - transaction mode on :6543 — server connections are multiplexed between
 *     clients, so many short-lived clients can share the same 15 slots.
 *
 * On Vercel every warm function instance owns a Prisma client, so session mode
 * exhausts the pool and queries start failing with `EMAXCONNSESSION: max
 * clients reached in session mode`. Move runtime traffic to transaction mode
 * and cap each instance at a single connection.
 *
 * Only Supabase pooler hosts are rewritten; local or direct database URLs are
 * left untouched. `DIRECT_URL` is deliberately not rewritten — migrations need
 * a real session connection.
 */
function useTransactionPooler(value: string | undefined): { url: string | undefined; changed: boolean } {
  if (!value) return { url: value, changed: false };

  try {
    const parsed = new URL(value);

    const isSupabasePooler = /(^|\.)pooler\.supabase\.com$/i.test(parsed.hostname);
    if (!isSupabasePooler) return { url: value, changed: false };

    let changed = false;

    if (parsed.port === '5432') {
      parsed.port = '6543';
      changed = true;
    }

    // Transaction mode cannot use prepared statements.
    if (!parsed.searchParams.has('pgbouncer')) {
      parsed.searchParams.set('pgbouncer', 'true');
      changed = true;
    }

    if (!parsed.searchParams.has('connection_limit')) {
      parsed.searchParams.set('connection_limit', '1');
      changed = true;
    }

    return { url: changed ? parsed.toString() : value, changed };
  } catch {
    return { url: value, changed: false };
  }
}

const originalDatabaseUrl = process.env.DATABASE_URL;
const originalDirectUrl = process.env.DIRECT_URL;

process.env.DATABASE_URL = normalizeDatabaseUrl(process.env.DATABASE_URL);
process.env.DIRECT_URL = normalizeDatabaseUrl(process.env.DIRECT_URL);

if (process.env.DATABASE_URL !== originalDatabaseUrl) {
  console.warn('[db] DATABASE_URL was normalized before Prisma initialization.');
}
if (process.env.DIRECT_URL !== originalDirectUrl) {
  console.warn('[db] DIRECT_URL was normalized before Prisma initialization.');
}

const pooled = useTransactionPooler(process.env.DATABASE_URL);
if (pooled.changed) {
  process.env.DATABASE_URL = pooled.url;
  console.warn('[db] DATABASE_URL now uses the transaction pooler (port 6543, connection_limit=1).');
}

const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['query', 'error'] : ['error'],
});

export default prisma;
