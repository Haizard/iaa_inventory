import type { Prisma, PrismaClient } from '@prisma/client';

type Db = PrismaClient | Prisma.TransactionClient;

/**
 * One round-trip bundle for the intelligence report.
 *
 * The production database is reached through a transaction pooler with a
 * single connection and roughly a second of latency per query. Running twenty
 * small Prisma queries therefore took ~25 seconds. Everything the report
 * needs is computed here in one Postgres query and returned as a JSON blob;
 * the report engine then turns it into the public, serialisable shape.
 */

export interface RawTotals {
  revenue: number;
  cost: number;
  units: number;
  sales: number;
  revenueToDate: number;
}

export interface RawPurchases {
  total: number;
  docs: number;
}

export interface RawBucket {
  bucket: string;
  revenue: number;
  cost: number;
  sales: number;
}

export interface RawPurchaseBucket {
  bucket: string;
  total: number;
}

export interface RawProduct {
  id: string;
  name: string;
  sku: string;
  stock: number;
  costPrice: number | string;
  shelf: string | null;
  category: string | null;
  tracked: boolean;
  minStock: number;
}

export interface RawProductSale {
  id: string;
  quantity: number;
  revenue: number;
  cost: number;
}

export interface RawLastSale {
  id: string;
  lastSale: string | null;
}

export interface RawLoss {
  id: string;
  quantity: number;
  name: string;
  sku: string;
  costPrice: number | string;
}

export interface RawInvoice {
  total: number | string;
  paid: number | string;
  dueDate: string | null;
  customerName: string;
}

export interface RawOrder {
  status: string;
  total: number | string;
}

export interface RawStaff {
  name: string;
  sales: number;
  revenue: number | string;
}

export interface ReportBundle {
  current: RawTotals;
  previous: RawTotals;
  currentPurchases: RawPurchases;
  previousPurchases: RawPurchases;
  currentRestockUnits: number;
  previousRestockUnits: number;
  series: RawBucket[];
  seriesPurchases: RawPurchaseBucket[];
  products: RawProduct[];
  productSales: RawProductSale[];
  lastSales: RawLastSale[];
  losses: RawLoss[];
  invoices: RawInvoice[];
  orders: RawOrder[];
  staff: RawStaff[];
}

export async function fetchReportBundle(
  db: Db,
  args: {
    from: Date;
    to: Date;
    previousFrom: Date;
    previousTo: Date;
    comparableTo: Date;
    previousComparableTo: Date;
    granularity: 'hour' | 'day' | 'month';
    timeZone: string;
  }
): Promise<ReportBundle> {
  const { from, to, previousFrom, previousTo, comparableTo, previousComparableTo, granularity, timeZone } = args;

  const rows = await db.$queryRaw<{ payload: string }[]>`
    WITH sale_lines AS (
      SELECT s."id", s."createdAt", s."totalAmount" AS revenue, s."userId",
             COALESCE(SUM(si."quantity" * p."costPrice"), 0) AS cost,
             COALESCE(SUM(si."quantity"), 0) AS units
      FROM "sales" s
      LEFT JOIN "sale_items" si ON si."saleId" = s."id"
      LEFT JOIN "products" p ON p."id" = si."productId"
      WHERE s."status" = 'COMPLETED'
      GROUP BY s."id"
    ),
    totals_current AS (
      SELECT COALESCE(SUM(revenue), 0)::float8 AS revenue,
             COALESCE(SUM(cost), 0)::float8 AS cost,
             COALESCE(SUM(units), 0)::int AS units,
             COUNT(*)::int AS sales,
             COALESCE(SUM(CASE WHEN "createdAt" < ${comparableTo} THEN revenue ELSE 0 END), 0)::float8 AS "revenueToDate"
      FROM sale_lines
      WHERE "createdAt" >= ${from} AND "createdAt" < ${to}
    ),
    totals_previous AS (
      SELECT COALESCE(SUM(revenue), 0)::float8 AS revenue,
             COALESCE(SUM(cost), 0)::float8 AS cost,
             COALESCE(SUM(units), 0)::int AS units,
             COUNT(*)::int AS sales,
             COALESCE(SUM(CASE WHEN "createdAt" < ${previousComparableTo} THEN revenue ELSE 0 END), 0)::float8 AS "revenueToDate"
      FROM sale_lines
      WHERE "createdAt" >= ${previousFrom} AND "createdAt" < ${previousTo}
    ),
    purchases_current AS (
      SELECT COALESCE(SUM("totalAmount"), 0)::float8 AS total, COUNT(*)::int AS docs
      FROM "purchases"
      WHERE "createdAt" >= ${from} AND "createdAt" < ${to}
    ),
    purchases_previous AS (
      SELECT COALESCE(SUM("totalAmount"), 0)::float8 AS total, COUNT(*)::int AS docs
      FROM "purchases"
      WHERE "createdAt" >= ${previousFrom} AND "createdAt" < ${previousTo}
    ),
    restocks_current AS (
      SELECT COALESCE(SUM("quantity"), 0)::float8 AS units
      FROM "stock_movements"
      WHERE "createdAt" >= ${from} AND "createdAt" < ${to} AND "type" = 'PURCHASE'
    ),
    restocks_previous AS (
      SELECT COALESCE(SUM("quantity"), 0)::float8 AS units
      FROM "stock_movements"
      WHERE "createdAt" >= ${previousFrom} AND "createdAt" < ${previousTo} AND "type" = 'PURCHASE'
    ),
    series_sales AS (
      SELECT bucket, SUM(revenue)::float8 AS revenue, SUM(cost)::float8 AS cost, COUNT(*)::int AS sales
      FROM (
        SELECT CASE ${granularity}
                 WHEN 'hour' THEN to_char(l."createdAt" AT TIME ZONE ${timeZone}, 'YYYY-MM-DD"T"HH24')
                 WHEN 'month' THEN to_char(l."createdAt" AT TIME ZONE ${timeZone}, 'YYYY-MM')
                 ELSE to_char(l."createdAt" AT TIME ZONE ${timeZone}, 'YYYY-MM-DD')
               END AS bucket,
               l.revenue, l.cost
        FROM sale_lines l
        WHERE l."createdAt" >= ${from} AND l."createdAt" < ${to}
      ) b
      GROUP BY bucket
    ),
    series_purchases AS (
      SELECT bucket, SUM(total)::float8 AS total
      FROM (
        SELECT CASE ${granularity}
                 WHEN 'hour' THEN to_char("createdAt" AT TIME ZONE ${timeZone}, 'YYYY-MM-DD"T"HH24')
                 WHEN 'month' THEN to_char("createdAt" AT TIME ZONE ${timeZone}, 'YYYY-MM')
                 ELSE to_char("createdAt" AT TIME ZONE ${timeZone}, 'YYYY-MM-DD')
               END AS bucket,
               "totalAmount" AS total
        FROM "purchases"
        WHERE "createdAt" >= ${from} AND "createdAt" < ${to}
      ) b
      GROUP BY bucket
    ),
    product_catalog AS (
      SELECT p."id" AS id, p."name" AS name, p."sku" AS sku, p."quantity" AS stock,
             p."costPrice" AS "costPrice", p."storageLocation" AS shelf,
             p."trackInventory" AS tracked, p."minStock" AS "minStock",
             c."name" AS category
      FROM "products" p
      LEFT JOIN "categories" c ON c."id" = p."categoryId"
    ),
    product_sales AS (
      SELECT si."productId" AS id,
             SUM(si."quantity")::int AS quantity,
             SUM(si."subtotal")::float8 AS revenue,
             SUM(si."quantity" * p."costPrice")::float8 AS cost
      FROM "sale_items" si
      JOIN "sales" s ON s."id" = si."saleId"
      JOIN "products" p ON p."id" = si."productId"
      WHERE s."status" = 'COMPLETED' AND s."createdAt" >= ${from} AND s."createdAt" < ${to}
      GROUP BY si."productId"
    ),
    last_sales AS (
      SELECT si."productId" AS id, MAX(s."createdAt") AS "lastSale"
      FROM "sale_items" si
      JOIN "sales" s ON s."id" = si."saleId"
      WHERE s."status" = 'COMPLETED'
      GROUP BY si."productId"
    ),
    losses AS (
      SELECT sm."productId" AS id, sm."quantity" AS quantity,
             COALESCE(p."name", 'Unknown') AS name,
             COALESCE(p."sku", 'unknown') AS sku,
             p."costPrice" AS "costPrice"
      FROM "stock_movements" sm
      LEFT JOIN "products" p ON p."id" = sm."productId"
      WHERE sm."createdAt" >= ${from} AND sm."createdAt" < ${to}
        AND sm."type" IN ('ADJUSTMENT', 'CANCELLATION', 'RETURN') AND sm."quantity" < 0
    ),
    invoices AS (
      SELECT i."totalAmount" AS total, i."amountPaid" AS paid, i."dueDate" AS "dueDate",
             COALESCE(c."name", i."customerName", 'Unknown customer') AS "customerName"
      FROM "invoices" i
      LEFT JOIN "customers" c ON c."id" = i."customerId"
      WHERE i."status" = 'ISSUED' AND i."type" = 'INVOICE'
    ),
    orders AS (
      SELECT "status"::text AS status, "totalAmount" AS total
      FROM "orders"
      WHERE "createdAt" >= ${from} AND "createdAt" < ${to}
    ),
    staff AS (
      SELECT u."name" AS name, COUNT(*)::int AS sales, SUM(s."totalAmount")::float8 AS revenue
      FROM "sales" s
      JOIN "users" u ON u."id" = s."userId"
      WHERE s."status" = 'COMPLETED' AND s."createdAt" >= ${from} AND s."createdAt" < ${to}
      GROUP BY u."id", u."name"
    )
    SELECT jsonb_build_object(
      'current', (SELECT row_to_json(t) FROM totals_current t),
      'previous', (SELECT row_to_json(t) FROM totals_previous t),
      'currentPurchases', (SELECT row_to_json(t) FROM purchases_current t),
      'previousPurchases', (SELECT row_to_json(t) FROM purchases_previous t),
      'currentRestockUnits', (SELECT units FROM restocks_current),
      'previousRestockUnits', (SELECT units FROM restocks_previous),
      'series', COALESCE((SELECT jsonb_agg(row_to_json(b) ORDER BY b.bucket) FROM series_sales b), '[]'::jsonb),
      'seriesPurchases', COALESCE((SELECT jsonb_agg(row_to_json(b) ORDER BY b.bucket) FROM series_purchases b), '[]'::jsonb),
      'products', COALESCE((SELECT jsonb_agg(row_to_json(p)) FROM product_catalog p), '[]'::jsonb),
      'productSales', COALESCE((SELECT jsonb_agg(row_to_json(p)) FROM product_sales p), '[]'::jsonb),
      'lastSales', COALESCE((SELECT jsonb_agg(row_to_json(l)) FROM last_sales l), '[]'::jsonb),
      'losses', COALESCE((SELECT jsonb_agg(row_to_json(l)) FROM losses l), '[]'::jsonb),
      'invoices', COALESCE((SELECT jsonb_agg(row_to_json(i)) FROM invoices i), '[]'::jsonb),
      'orders', COALESCE((SELECT jsonb_agg(row_to_json(o)) FROM orders o), '[]'::jsonb),
      'staff', COALESCE((SELECT jsonb_agg(row_to_json(s)) FROM staff s), '[]'::jsonb)
    )::text AS payload
  `;

  return JSON.parse(rows[0].payload) as ReportBundle;
}
