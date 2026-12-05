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

const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['query', 'error'] : ['error'],
});

export default prisma;
