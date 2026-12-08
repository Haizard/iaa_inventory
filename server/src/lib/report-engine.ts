import { Prisma, PrismaClient } from '@prisma/client';
import prisma from './prisma';
import { fetchReportBundle, type ReportBundle } from './report-bundle';

type Db = PrismaClient | Prisma.TransactionClient;

// ─────────────────────────────────────────────────────────────────────────────
// PERIODS
// ─────────────────────────────────────────────────────────────────────────────

export type PeriodPreset = 'today' | 'yesterday' | 'week' | 'month' | 'quarter' | 'year' | 'custom';

export interface ResolvedPeriod {
  preset: PeriodPreset;
  /** Inclusive start of the period. */
  from: Date;
  /** Exclusive end of the period (00:00 of the following day/boundary). */
  to: Date;
  /** Same-length window immediately before `from`, for comparison. */
  previousFrom: Date;
  previousTo: Date;
  label: string;
  shortLabel: string;
  /** Number of calendar days covered, at least 1. */
  days: number;
  /** True when the window is a single business day, so a "closing" verdict applies. */
  isDay: boolean;
}

const DAY_MS = 86_400_000;

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);

const fmt = (date: Date, options: Intl.DateTimeFormatOptions) =>
  date.toLocaleDateString('en-GB', options);

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const dayLabel = (date: Date) => fmt(date, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });

/**
 * Timezone used whenever Postgres has to bucket rows itself.
 *
 * `date_trunc` runs in UTC on the server unless told otherwise, which shifts
 * every bucket for a shop east or west of Greenwich: a sale at 01:00 local lands
 * in the previous UTC day. The application's own windows are built on local
 * calendar days, so the two must agree.
 */
const LOCAL_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** `YYYY-MM-DD` on the local calendar. Never use toISOString() for day keys. */
const dayKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** `YYYY-MM` on the local calendar. */
const monthKey = (date: Date): string => dayKey(date).slice(0, 7);

/**
 * Resolves a period to a half-open window `[from, to)`.
 *
 * Transitions are computed on local calendar days rather than by subtracting
 * milliseconds, so a period that spans a clock change still covers whole days.
 * The comparison window is the same number of days immediately before the
 * period, which keeps day-over-day and month-over-month deltas honest.
 */
export function resolvePeriod(
  preset: PeriodPreset,
  options: { from?: string | Date | null; to?: string | Date | null } = {},
  now: Date = new Date()
): ResolvedPeriod {
  const today = startOfDay(now);
  let from: Date;
  let to: Date;

  switch (preset) {
    case 'today':
      from = today;
      to = addDays(today, 1);
      break;
    case 'yesterday':
      from = addDays(today, -1);
      to = today;
      break;
    case 'week': {
      // Week starts on Monday.
      const offset = (today.getDay() + 6) % 7;
      from = addDays(today, -offset);
      to = addDays(from, 7);
      break;
    }
    case 'month':
      from = new Date(today.getFullYear(), today.getMonth(), 1);
      to = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      break;
    case 'quarter': {
      const quarterStartMonth = Math.floor(today.getMonth() / 3) * 3;
      from = new Date(today.getFullYear(), quarterStartMonth, 1);
      to = new Date(today.getFullYear(), quarterStartMonth + 3, 1);
      break;
    }
    case 'year':
      from = new Date(today.getFullYear(), 0, 1);
      to = new Date(today.getFullYear() + 1, 0, 1);
      break;
    case 'custom': {
      const start = options.from ? new Date(options.from) : today;
      if (Number.isNaN(start.getTime())) throw new Error('Invalid "from" date');
      from = startOfDay(start);
      if (options.to) {
        const end = new Date(options.to);
        if (Number.isNaN(end.getTime())) throw new Error('Invalid "to" date');
        // "to" is inclusive as a date, so the window ends the next morning.
        to = addDays(startOfDay(end), 1);
      } else {
        to = addDays(from, 1);
      }
      if (to <= from) throw new Error('The end date must be on or after the start date');
      break;
    }
    default:
      throw new Error(`Unknown period "${String(preset)}"`);
  }

  const days = Math.max(1, Math.round((to.getTime() - from.getTime()) / DAY_MS));
  const previousTo = from;
  const previousFrom = addDays(from, -days);

  const isDay = days === 1;
  let label: string;
  let shortLabel: string;

  if (isDay) {
    label = sameDay(from, today) ? `Today — ${dayLabel(from)}` : dayLabel(from);
    shortLabel = fmt(from, { day: '2-digit', month: 'short' });
  } else if (preset === 'week') {
    label = `Week of ${fmt(from, { day: '2-digit', month: 'short' })} – ${fmt(addDays(to, -1), {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })}`;
    shortLabel = 'This week';
  } else if (preset === 'month') {
    label = fmt(from, { month: 'long', year: 'numeric' });
    shortLabel = fmt(from, { month: 'short', year: 'numeric' });
  } else if (preset === 'quarter') {
    label = `Quarter ${Math.floor(from.getMonth() / 3) + 1}, ${from.getFullYear()}`;
    shortLabel = `Q${Math.floor(from.getMonth() / 3) + 1} ${from.getFullYear()}`;
  } else if (preset === 'year') {
    label = `Year ${from.getFullYear()}`;
    shortLabel = String(from.getFullYear());
  } else {
    label = `${fmt(from, { day: '2-digit', month: 'short', year: 'numeric' })} – ${fmt(addDays(to, -1), {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })}`;
    shortLabel = `${fmt(from, { day: '2-digit', month: 'short' })} – ${fmt(addDays(to, -1), {
      day: '2-digit',
      month: 'short',
    })}`;
  }

  return {
    preset,
    from,
    to,
    previousFrom,
    previousTo,
    label,
    shortLabel,
    days,
    isDay,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// RESULT SHAPES
// ─────────────────────────────────────────────────────────────────────────────

export interface Delta {
  /** Percentage change against the comparison window; null when the base was 0. */
  pct: number | null;
  /** Absolute change. */
  abs: number;
  /** 'up' | 'down' | 'flat' */
  direction: 'up' | 'down' | 'flat';
}

export interface MoneyTotals {
  revenue: number;
  costOfGoods: number;
  grossProfit: number;
  purchases: number;
  stockInvestment: number;
  netCashMovement: number;
  grossMarginPct: number;
  salesCount: number;
  unitsSold: number;
  averageSale: number;
}

export interface ComparisonTotals extends MoneyTotals {
  /** Purchases over the same window, for the cash view. */
  dayPurchases: number;
}

export interface DaySeriesPoint {
  date: string;
  label: string;
  revenue: number;
  profit: number;
  purchases: number;
  salesCount: number;
}

export interface ProductInsight {
  id: string;
  name: string;
  sku: string;
  category: string | null;
  quantity: number;
  revenue: number;
  cost: number;
  profit: number;
  marginPct: number;
  /** Units in stock right now, added later from a separate query. */
  stock?: number;
  shelf?: string | null;
}

export interface DeadStockInsight extends ProductInsight {
  daysSinceSold: number | null;
  stockValue: number;
}

export interface LossInsight {
  quantity: number;
  value: number;
  movements: number;
  topProducts: { name: string; sku: string; quantity: number; value: number }[];
}

export interface ReceivablesInsight {
  outstanding: number;
  overdue: number;
  overdueInvoices: number;
  totalInvoices: number;
  topDebtors: { name: string; amount: number; daysLate: number }[];
}

export interface FocusItem {
  severity: 'critical' | 'warning' | 'opportunity' | 'good';
  title: string;
  detail: string;
  /** Optional number to display next to the item, already formatted for display. */
  metric?: string;
}

export interface Verdict {
  status: 'profitable' | 'break_even' | 'loss';
  headline: string;
  detail: string;
  /** Cash position of the day: money in from sales minus money out on purchases. */
  cashPosition: number;
}

export interface IntelligenceReport {
  period: {
    preset: PeriodPreset;
    label: string;
    shortLabel: string;
    from: string;
    to: string;
    days: number;
    isDay: boolean;
  };
  comparison: {
    label: string;
    from: string;
    to: string;
  };
  currency: string;
  /** Revenue restricted to the same elapsed stretch in both periods. */
  current: MoneyTotals & { revenueToDate: number };
  previous: MoneyTotals & { revenueToDate: number };
  deltas: {
    revenue: Delta;
    grossProfit: Delta;
    netCashMovement: Delta;
    unitsSold: Delta;
    salesCount: Delta;
    averageSale: Delta;
    grossMarginPct: Delta;
  };
  series: DaySeriesPoint[];
  closing: Verdict;
  focus: FocusItem[];
  products: {
    top: ProductInsight[];
    weak: ProductInsight[];
    deadStock: DeadStockInsight[];
  };
  inventory: {
    stockValue: number;
    unitsOnHand: number;
    lowStock: { name: string; sku: string; quantity: number; minStock: number; shelf: string | null }[];
    outOfStock: { name: string; sku: string; shelf: string | null }[];
    shelves: number;
    unlocated: number;
  };
  losses: LossInsight;
  receivables: ReceivablesInsight;
  onlineOrders: {
    placed: number;
    completed: number;
    pending: number;
    value: number;
  };
  staffActivity: { name: string; sales: number; revenue: number }[];
  generatedAt: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

const num = (value: Prisma.Decimal | number | string | null | undefined): number =>
  value === null || value === undefined ? 0 : Number(value);

const pct = (part: number, whole: number): number =>
  whole === 0 ? 0 : Math.round((part / whole) * 1000) / 10;

export const delta = (current: number, previous: number): Delta => {
  const abs = Math.round((current - previous) * 100) / 100;
  if (previous === 0) {
    return { pct: null, abs, direction: current === 0 ? 'flat' : current > 0 ? 'up' : 'down' };
  }
  const change = ((current - previous) / Math.abs(previous)) * 100;
  const rounded = Math.round(change * 10) / 10;
  return { pct: rounded, abs, direction: rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'flat' };
};

const sumBy = <T>(rows: T[], pick: (row: T) => number) => rows.reduce((total, row) => total + pick(row), 0);

// ─────────────────────────────────────────────────────────────────────────────
// MAIN BUILDER
// ─────────────────────────────────────────────────────────────────────────────

async function totalsForWindow(
  db: Db,
  from: Date,
  to: Date,
  isDay: boolean,
  // Second, cut-down window ending at the same elapsed offset in the previous
  // period, so a part-finished week can be compared with the same stretch.
  comparableTo?: Date
): Promise<MoneyTotals & { revenueToDate: number }> {
  // Sequential on purpose: the production pooler runs a single connection, so
  // parallel queries just queue and risk a pool timeout.
  const sales = await db.sale.findMany({
    where: { createdAt: { gte: from, lt: to }, status: 'COMPLETED' },
    select: {
      totalAmount: true,
      items: { select: { quantity: true, unitPrice: true, product: { select: { costPrice: true } } } },
    },
  });

  const purchases = await db.purchase.findMany({
    where: { createdAt: { gte: from, lt: to } },
    select: { totalAmount: true },
  });

  // Restocks are inventory being converted into stock, so they are part of the
  // period's investment even when the purchase document is recorded elsewhere.
  const restocks = await db.stockMovement.aggregate({
    where: { createdAt: { gte: from, lt: to }, type: 'PURCHASE' },
    _sum: { quantity: true },
  });

  // Revenue restricted to the comparable stretch, for like-for-like trends.
  const comparableSales = comparableTo
    ? await db.sale.findMany({
        where: { createdAt: { gte: from, lt: comparableTo }, status: 'COMPLETED' },
        select: { totalAmount: true },
      })
    : sales;
  const revenueToDate = sumBy(comparableSales, (s) => num(s.totalAmount));

  let revenue = 0;
  let costOfGoods = 0;
  let unitsSold = 0;
  for (const sale of sales) {
    revenue += num(sale.totalAmount);
    for (const item of sale.items) {
      unitsSold += item.quantity;
      costOfGoods += item.quantity * num(item.product?.costPrice);
    }
  }

  const purchaseTotal = sumBy(purchases, (p) => num(p.totalAmount));
  const restockUnits = Math.abs(restocks._sum.quantity ?? 0);

  // Restocked units are valued at the period's average purchase cost so the
  // investment figure is comparable with purchases recorded as documents.
  const averageUnitCost = (() => {
    const purchasedUnits = purchases.length;
    if (!purchasedUnits || restockUnits === 0) return 0;
    return purchaseTotal / Math.max(1, restockUnits);
  })();
  const restockValue = Math.round(restockUnits * averageUnitCost);

  const grossProfit = revenue - costOfGoods;
  const stockInvestment = purchaseTotal + (purchases.length ? 0 : restockValue);
  const salesCount = sales.length;

  return {
    revenue: Math.round(revenue),
    costOfGoods: Math.round(costOfGoods),
    grossProfit: Math.round(grossProfit),
    purchases: Math.round(purchaseTotal),
    stockInvestment,
    netCashMovement: Math.round(revenue - purchaseTotal),
    grossMarginPct: pct(grossProfit, revenue),
    salesCount,
    unitsSold,
    averageSale: salesCount ? Math.round(revenue / salesCount) : 0,
    revenueToDate: Math.round(revenueToDate),
  };
}

async function seriesFor(db: Db, period: ResolvedPeriod): Promise<DaySeriesPoint[]> {
  // A year of daily points is unreadable, so long windows group by month.
  const groupByMonth = period.days > 62;

  if (groupByMonth) {
    const rows = await db.$queryRaw<{ bucket: Date; revenue: number; cost: number; purchases: number; sales: number }[]>`
      SELECT date_trunc('month', per_sale."createdAt" AT TIME ZONE ${LOCAL_TZ})::timestamptz AS bucket,
             SUM(per_sale.revenue)::float AS revenue,
             COALESCE(SUM(per_sale.cost), 0)::float AS cost,
             0 AS purchases,
             COUNT(*)::int AS sales
      FROM (
        SELECT s."id", s."createdAt", s."totalAmount" AS revenue,
               COALESCE(SUM(si."quantity" * p."costPrice"), 0) AS cost
        FROM "sales" s
        LEFT JOIN "sale_items" si ON si."saleId" = s."id"
        LEFT JOIN "products" p ON p."id" = si."productId"
        WHERE s."status" = 'COMPLETED' AND s."createdAt" >= ${period.from} AND s."createdAt" < ${period.to}
        GROUP BY s."id", s."createdAt", s."totalAmount"
      ) per_sale
      GROUP BY 1
      ORDER BY 1
    `;
    const purchaseRows = await db.$queryRaw<{ bucket: Date; total: number }[]>`
      SELECT date_trunc('month', "createdAt" AT TIME ZONE ${LOCAL_TZ})::timestamptz AS bucket, SUM("totalAmount")::float AS total
      FROM "purchases"
      WHERE "createdAt" >= ${period.from} AND "createdAt" < ${period.to}
      GROUP BY 1
      ORDER BY 1
    `;
    const purchaseMap = new Map(purchaseRows.map((r) => [monthKey(r.bucket), r.total]));

    const points: DaySeriesPoint[] = [];
    const cursor = new Date(period.from.getFullYear(), period.from.getMonth(), 1);
    while (cursor < period.to) {
      const key = monthKey(cursor);
      const row = rows.find((r) => monthKey(r.bucket) === key);
      points.push({
        date: dayKey(cursor),
        label: fmt(cursor, { month: 'short' }),
        revenue: Math.round(row?.revenue ?? 0),
        profit: Math.round((row?.revenue ?? 0) - (row?.cost ?? 0)),
        purchases: Math.round(purchaseMap.get(key) ?? 0),
        salesCount: row?.sales ?? 0,
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return points;
  }

  // A single day has no room for a series. Show the shape of the day instead:
  // when the money actually came in, hour by hour.
  if (period.isDay) {
    const rows = await db.$queryRaw<{ bucket: Date; revenue: number; cost: number; sales: number }[]>`
      SELECT date_trunc('hour', per_sale."createdAt" AT TIME ZONE ${LOCAL_TZ})::timestamptz AS bucket,
             SUM(per_sale.revenue)::float AS revenue,
             COALESCE(SUM(per_sale.cost), 0)::float AS cost,
             COUNT(*)::int AS sales
      FROM (
        SELECT s."id", s."createdAt", s."totalAmount" AS revenue,
               COALESCE(SUM(si."quantity" * p."costPrice"), 0) AS cost
        FROM "sales" s
        LEFT JOIN "sale_items" si ON si."saleId" = s."id"
        LEFT JOIN "products" p ON p."id" = si."productId"
        WHERE s."status" = 'COMPLETED' AND s."createdAt" >= ${period.from} AND s."createdAt" < ${period.to}
        GROUP BY s."id", s."createdAt", s."totalAmount"
      ) per_sale
      GROUP BY 1
      ORDER BY 1
    `;
    const purchaseRows = await db.$queryRaw<{ bucket: Date; total: number }[]>`
      SELECT date_trunc('hour', "createdAt" AT TIME ZONE ${LOCAL_TZ})::timestamptz AS bucket, SUM("totalAmount")::float AS total
      FROM "purchases"
      WHERE "createdAt" >= ${period.from} AND "createdAt" < ${period.to}
      GROUP BY 1
      ORDER BY 1
    `;
    const byHour = (date: Date) => `${dayKey(date)}T${String(date.getHours()).padStart(2, '0')}`;
    const salesMap = new Map(rows.map((r) => [byHour(r.bucket), r]));
    const purchaseMap = new Map(purchaseRows.map((r) => [byHour(r.bucket), r.total]));

    // Trading hours only: keep every hour between the first and last hour that
    // moved money, so an empty day still renders one honest point.
    const hourKeys = [...salesMap.keys(), ...purchaseMap.keys()].sort();
    const firstHour = hourKeys.length ? Number(hourKeys[0].slice(11)) : 8;
    const lastHour = hourKeys.length ? Number(hourKeys[hourKeys.length - 1].slice(11)) : 9;

    const points: DaySeriesPoint[] = [];
    for (let hour = firstHour; hour <= lastHour; hour += 1) {
      const stamp = new Date(period.from.getTime() + hour * 3_600_000);
      const key = byHour(stamp);
      const row = salesMap.get(key);
      points.push({
        date: key,
        label: `${String(hour).padStart(2, '0')}:00`,
        revenue: Math.round(row?.revenue ?? 0),
        profit: Math.round((row?.revenue ?? 0) - (row?.cost ?? 0)),
        purchases: Math.round(purchaseMap.get(key) ?? 0),
        salesCount: row?.sales ?? 0,
      });
    }
    return points;
  }

  const rows = await db.$queryRaw<{ bucket: Date; revenue: number; cost: number; sales: number }[]>`
    SELECT date_trunc('day', per_sale."createdAt" AT TIME ZONE ${LOCAL_TZ})::timestamptz AS bucket,
           SUM(per_sale.revenue)::float AS revenue,
           COALESCE(SUM(per_sale.cost), 0)::float AS cost,
           COUNT(*)::int AS sales
    FROM (
      SELECT s."id", s."createdAt", s."totalAmount" AS revenue,
             COALESCE(SUM(si."quantity" * p."costPrice"), 0) AS cost
      FROM "sales" s
      LEFT JOIN "sale_items" si ON si."saleId" = s."id"
      LEFT JOIN "products" p ON p."id" = si."productId"
      WHERE s."status" = 'COMPLETED' AND s."createdAt" >= ${period.from} AND s."createdAt" < ${period.to}
      GROUP BY s."id", s."createdAt", s."totalAmount"
    ) per_sale
    GROUP BY 1
    ORDER BY 1
  `;
  const purchaseRows = await db.$queryRaw<{ bucket: Date; total: number }[]>`
    SELECT date_trunc('day', "createdAt" AT TIME ZONE ${LOCAL_TZ})::timestamptz AS bucket, SUM("totalAmount")::float AS total
    FROM "purchases"
    WHERE "createdAt" >= ${period.from} AND "createdAt" < ${period.to}
    GROUP BY 1
    ORDER BY 1
  `;

  const salesMap = new Map(rows.map((r) => [dayKey(r.bucket), r]));
  const purchaseMap = new Map(purchaseRows.map((r) => [dayKey(r.bucket), r.total]));

  const points: DaySeriesPoint[] = [];
  for (let offset = 0; offset < period.days; offset += 1) {
    const day = addDays(period.from, offset);
    const row = salesMap.get(dayKey(day));
    points.push({
      date: dayKey(day),
      label: fmt(day, { day: '2-digit', month: 'short' }),
      revenue: Math.round(row?.revenue ?? 0),
      profit: Math.round((row?.revenue ?? 0) - (row?.cost ?? 0)),
      purchases: Math.round(purchaseMap.get(dayKey(day)) ?? 0),
      salesCount: row?.sales ?? 0,
    });
  }
  return points;
}

interface ProductRow {
  productId: string;
  quantity: number;
  revenue: number;
  cost: number;
}

async function productPerformance(db: Db, period: ResolvedPeriod): Promise<ProductRow[]> {
  const items = await db.saleItem.findMany({
    where: { sale: { createdAt: { gte: period.from, lt: period.to }, status: 'COMPLETED' } },
    select: {
      productId: true,
      quantity: true,
      subtotal: true,
      product: { select: { costPrice: true } },
    },
  });

  const map = new Map<string, ProductRow>();
  for (const item of items) {
    const existing = map.get(item.productId) ?? {
      productId: item.productId,
      quantity: 0,
      revenue: 0,
      cost: 0,
    };
    existing.quantity += item.quantity;
    existing.revenue += num(item.subtotal);
    existing.cost += item.quantity * num(item.product?.costPrice);
    map.set(item.productId, existing);
  }
  return [...map.values()];
}

/**
 * Builds the full intelligence report for one period.
 *
 * The shape is deliberately flat and serialisable so the API, the on-screen
 * report and the PDF all render from exactly the same numbers.
 */
/**
 * The un-bundled implementation, kept as a fallback: if the single SQL query
 * ever fails against a differently-shaped database, the report still works.
 */
async function buildIntelligenceReportSlow(
  period: ResolvedPeriod,
  db: Db = prisma,
  options: { currency?: string; topN?: number } = {}
): Promise<IntelligenceReport> {
  const currency = options.currency ?? 'TZS';
  const topN = options.topN ?? 6;

  // ── Period totals, sequentially ──
  // How far into the period are we? A part-finished week must be judged against
  // the same number of days in the previous week, not the whole of it.
  const elapsedDays = period.isDay
    ? 1
    : Math.min(period.days, Math.max(1, Math.floor((Date.now() - period.from.getTime()) / DAY_MS) + 1));
  const comparableTo =
    elapsedDays < period.days ? new Date(period.from.getTime() + elapsedDays * DAY_MS) : undefined;
  const previousComparableTo = comparableTo
    ? new Date(period.previousFrom.getTime() + elapsedDays * DAY_MS)
    : undefined;

  const current = await totalsForWindow(db, period.from, period.to, period.isDay, comparableTo);
  const previous = await totalsForWindow(
    db,
    period.previousFrom,
    period.previousTo,
    period.isDay,
    previousComparableTo
  );
  const series = await seriesFor(db, period);
  const performance = await productPerformance(db, period);

  // ── Product names for the performance rows ──
  const productIds = performance.map((row) => row.productId);
  const productRows = productIds.length
    ? await db.product.findMany({
        where: { id: { in: productIds } },
        select: {
          id: true,
          name: true,
          sku: true,
          quantity: true,
          costPrice: true,
          price: true,
          storageLocation: true,
          category: { select: { name: true } },
        },
      })
    : [];
  const productMap = new Map(productRows.map((p) => [p.id, p]));

  const enrich = (row: ProductRow): ProductInsight => {
    const product = productMap.get(row.productId);
    return {
      id: row.productId,
      name: product?.name ?? 'Unknown product',
      sku: product?.sku ?? '—',
      category: product?.category?.name ?? null,
      quantity: row.quantity,
      revenue: Math.round(row.revenue),
      cost: Math.round(row.cost),
      profit: Math.round(row.revenue - row.cost),
      marginPct: pct(row.revenue - row.cost, row.revenue),
      stock: product?.quantity ?? 0,
      shelf: product?.storageLocation ?? null,
    };
  };

  const sorted = [...performance].sort((a, b) => b.revenue - a.revenue);
  const top = sorted.slice(0, topN).map(enrich);

  // "Weak" means it moved stock but made no money — ranked by worst margin,
  // then by how much capital it tied up.
  const weak = sorted
    .map(enrich)
    .filter((item) => item.revenue > 0 && item.profit <= 0)
    .sort((a, b) => a.marginPct - b.marginPct || b.revenue - a.revenue)
    .slice(0, topN);

  // ── Dead stock: on the shelf, worth money, not sold in this period ──
  const soldIds = new Set(performance.map((row) => row.productId));
  // Keep this query flat. Asking Prisma for the newest sale per product forces
  // it to materialise every sale_item for every product, which took >20s on the
  // single-connection pooler. We only need last-sale dates for the handful of
  // products that actually make the top list, so fetch those separately below.
  const inStock = await db.product.findMany({
    where: { trackInventory: true, quantity: { gt: 0 } },
    select: {
      id: true,
      name: true,
      sku: true,
      quantity: true,
      costPrice: true,
      storageLocation: true,
      category: { select: { name: true } },
    },
    orderBy: { quantity: 'desc' },
  });

  const deadStock: DeadStockInsight[] = inStock
    .filter((product) => !soldIds.has(product.id))
    .map((product) => ({
      id: product.id,
      name: product.name,
      sku: product.sku,
      category: product.category?.name ?? null,
      quantity: product.quantity,
      revenue: 0,
      cost: 0,
      profit: 0,
      marginPct: 0,
      stock: product.quantity,
      shelf: product.storageLocation,
      daysSinceSold: null as number | null,
      stockValue: Math.round(product.quantity * num(product.costPrice)),
    }))
    .sort((a, b) => b.stockValue - a.stockValue)
    .slice(0, topN);

  if (deadStock.length) {
    const ids = deadStock.map((p) => p.id);
    const lastSales = await db.$queryRaw<{ productId: string; lastSale: Date | null }[]>`
      SELECT si."productId" AS "productId", MAX(s."createdAt") AS "lastSale"
      FROM "sale_items" si
      JOIN "sales" s ON s."id" = si."saleId"
      WHERE s."status" = 'COMPLETED' AND si."productId" IN (${Prisma.join(ids)})
      GROUP BY si."productId"
    `;
    const byId = new Map(lastSales.map((row) => [row.productId, row.lastSale]));
    for (const product of deadStock) {
      const lastSale = byId.get(product.id);
      if (lastSale) {
        product.daysSinceSold = Math.floor((period.to.getTime() - lastSale.getTime()) / DAY_MS);
      }
    }
  }

  // ── Inventory health ──
  const inventoryProducts = await db.product.findMany({
    where: { trackInventory: true },
    select: {
      name: true,
      sku: true,
      quantity: true,
      minStock: true,
      costPrice: true,
      storageLocation: true,
    },
  });

  const stockValue = Math.round(
    sumBy(inventoryProducts, (p) => p.quantity * num(p.costPrice))
  );
  const unitsOnHand = sumBy(inventoryProducts, (p) => p.quantity);
  const lowStock = inventoryProducts
    .filter((p) => p.quantity > 0 && p.quantity <= p.minStock)
    .sort((a, b) => a.quantity - b.quantity)
    .slice(0, 8)
    .map((p) => ({
      name: p.name,
      sku: p.sku,
      quantity: p.quantity,
      minStock: p.minStock,
      shelf: p.storageLocation,
    }));
  const outOfStock = inventoryProducts
    .filter((p) => p.quantity <= 0)
    .slice(0, 8)
    .map((p) => ({ name: p.name, sku: p.sku, shelf: p.storageLocation }));

  const shelfCodes = new Set(
    inventoryProducts.map((p) => p.storageLocation?.trim()).filter((v): v is string => Boolean(v))
  );
  const unlocated = inventoryProducts.filter((p) => !p.storageLocation?.trim()).length;

  // ── Losses: stock that left without being sold ──
  const lossMovements = await db.stockMovement.findMany({
    where: {
      createdAt: { gte: period.from, lt: period.to },
      type: { in: ['ADJUSTMENT', 'CANCELLATION', 'RETURN'] },
      quantity: { lt: 0 },
    },
    select: {
      quantity: true,
      product: { select: { name: true, sku: true, costPrice: true } },
    },
  });

  const lossByProduct = new Map<string, { name: string; sku: string; quantity: number; value: number }>();
  let lossQuantity = 0;
  let lossValue = 0;
  for (const movement of lossMovements) {
    const units = Math.abs(movement.quantity);
    const value = units * num(movement.product?.costPrice);
    lossQuantity += units;
    lossValue += value;
    const key = movement.product?.sku ?? 'unknown';
    const entry = lossByProduct.get(key) ?? {
      name: movement.product?.name ?? 'Unknown',
      sku: key,
      quantity: 0,
      value: 0,
    };
    entry.quantity += units;
    entry.value += value;
    lossByProduct.set(key, entry);
  }

  const losses: LossInsight = {
    quantity: lossQuantity,
    value: Math.round(lossValue),
    movements: lossMovements.length,
    topProducts: [...lossByProduct.values()]
      .sort((a, b) => b.value - a.value)
      .slice(0, 5)
      .map((p) => ({ ...p, value: Math.round(p.value) })),
  };

  // ── Receivables (balance sheet, not period-bound) ──
  const invoiceRows = await db.invoice.findMany({
    where: { status: 'ISSUED', type: 'INVOICE' },
    select: {
      totalAmount: true,
      amountPaid: true,
      dueDate: true,
      customerName: true,
      customer: { select: { name: true } },
    },
  });

  const now = new Date();
  let outstanding = 0;
  let overdue = 0;
  let overdueInvoices = 0;
  const debtorMap = new Map<string, { amount: number; daysLate: number }>();
  for (const invoice of invoiceRows) {
    const due = num(invoice.totalAmount) - num(invoice.amountPaid);
    if (due <= 0) continue;
    outstanding += due;
    if (invoice.dueDate && invoice.dueDate < now) {
      overdue += due;
      overdueInvoices += 1;
      const daysLate = Math.floor((now.getTime() - invoice.dueDate.getTime()) / DAY_MS);
      // Prefer the live customer record, fall back to the name snapshotted on the invoice.
      const name = invoice.customer?.name || invoice.customerName || 'Unknown customer';
      const entry = debtorMap.get(name) ?? { amount: 0, daysLate };
      entry.amount += due;
      entry.daysLate = Math.max(entry.daysLate, daysLate);
      debtorMap.set(name, entry);
    }
  }

  const receivables: ReceivablesInsight = {
    outstanding: Math.round(outstanding),
    overdue: Math.round(overdue),
    overdueInvoices,
    totalInvoices: invoiceRows.length,
    topDebtors: [...debtorMap.entries()]
      .map(([name, value]) => ({ name, amount: Math.round(value.amount), daysLate: value.daysLate }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5),
  };

  // ── Online orders placed in the window ──
  const orders = await db.order.findMany({
    where: { createdAt: { gte: period.from, lt: period.to } },
    select: { status: true, totalAmount: true },
  });
  const onlineOrders = {
    placed: orders.length,
    completed: orders.filter((o) => o.status === 'COMPLETED').length,
    pending: orders.filter((o) => o.status === 'PENDING' || o.status === 'CONFIRMED').length,
    value: Math.round(sumBy(orders, (o) => num(o.totalAmount))),
  };

  // ── Staff activity ──
  const staffRows = await db.sale.groupBy({
    by: ['userId'],
    where: { createdAt: { gte: period.from, lt: period.to }, status: 'COMPLETED' },
    _sum: { totalAmount: true },
    _count: { _all: true },
  });
  const staffIds = staffRows.map((row) => row.userId);
  const staffUsers = staffIds.length
    ? await db.user.findMany({ where: { id: { in: staffIds } }, select: { id: true, name: true } })
    : [];
  const staffName = new Map(staffUsers.map((u) => [u.id, u.name]));
  const staffActivity = staffRows
    .map((row) => ({
      name: staffName.get(row.userId) ?? 'Unknown',
      sales: row._count._all,
      revenue: Math.round(num(row._sum.totalAmount)),
    }))
    .sort((a, b) => b.revenue - a.revenue);

  // ── Verdict and focus ──
  const closing = buildVerdict(period, current, currency);
  const focus = buildFocus({
    period,
    current,
    previous,
    top,
    weak,
    deadStock,
    inventory: { lowStock, outOfStock, unlocated },
    losses,
    receivables,
    onlineOrders,
    currency,
  });

  return {
    period: {
      preset: period.preset,
      label: period.label,
      shortLabel: period.shortLabel,
      from: period.from.toISOString(),
      to: period.to.toISOString(),
      days: period.days,
      isDay: period.isDay,
    },
    comparison: {
      label: period.isDay ? 'vs previous day' : `vs previous ${period.days} days`,
      from: period.previousFrom.toISOString(),
      to: period.previousTo.toISOString(),
    },
    currency,
    current,
    previous,
    deltas: {
      revenue: delta(current.revenue, previous.revenue),
      grossProfit: delta(current.grossProfit, previous.grossProfit),
      netCashMovement: delta(current.netCashMovement, previous.netCashMovement),
      unitsSold: delta(current.unitsSold, previous.unitsSold),
      salesCount: delta(current.salesCount, previous.salesCount),
      averageSale: delta(current.averageSale, previous.averageSale),
      grossMarginPct: delta(current.grossMarginPct, previous.grossMarginPct),
    },
    series,
    closing,
    focus,
    products: { top, weak, deadStock },
    inventory: {
      stockValue,
      unitsOnHand,
      lowStock,
      outOfStock,
      shelves: shelfCodes.size,
      unlocated,
    },
    losses,
    receivables,
    onlineOrders,
    staffActivity,
    generatedAt: new Date().toISOString(),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// FAST BUILDER — one SQL round trip, then pure JS
// ─────────────────────────────────────────────────────────────────────────────

function totalsFromBundle(
  raw: ReportBundle['current'],
  purchase: ReportBundle['currentPurchases'],
  restockUnits: number
): MoneyTotals & { revenueToDate: number } {
  const revenue = num(raw.revenue);
  const costOfGoods = num(raw.cost);
  const grossProfit = revenue - costOfGoods;
  const purchaseTotal = num(purchase.total);
  const units = Math.abs(num(restockUnits));

  // Restocked units are valued at the period's average purchase cost so the
  // investment figure is comparable with purchases recorded as documents.
  const averageUnitCost = purchase.docs && units ? purchaseTotal / Math.max(1, units) : 0;
  const restockValue = Math.round(units * averageUnitCost);
  const salesCount = num(raw.sales);

  return {
    revenue: Math.round(revenue),
    costOfGoods: Math.round(costOfGoods),
    grossProfit: Math.round(grossProfit),
    purchases: Math.round(purchaseTotal),
    stockInvestment: purchaseTotal + (purchase.docs ? 0 : restockValue),
    netCashMovement: Math.round(revenue - purchaseTotal),
    grossMarginPct: pct(grossProfit, revenue),
    salesCount,
    unitsSold: num(raw.units),
    averageSale: salesCount ? Math.round(revenue / salesCount) : 0,
    revenueToDate: Math.round(num(raw.revenueToDate)),
  };
}

function seriesFromBundle(
  bundle: ReportBundle,
  period: ResolvedPeriod,
  granularity: 'hour' | 'day' | 'month'
): DaySeriesPoint[] {
  const salesMap = new Map(bundle.series.map((row) => [row.bucket, row]));
  const purchaseMap = new Map(bundle.seriesPurchases.map((row) => [row.bucket, num(row.total)]));

  if (granularity === 'month') {
    const points: DaySeriesPoint[] = [];
    const cursor = new Date(period.from.getFullYear(), period.from.getMonth(), 1);
    while (cursor < period.to) {
      const key = monthKey(cursor);
      const row = salesMap.get(key);
      points.push({
        date: dayKey(cursor),
        label: fmt(cursor, { month: 'short' }),
        revenue: Math.round(num(row?.revenue)),
        profit: Math.round(num(row?.revenue) - num(row?.cost)),
        purchases: Math.round(purchaseMap.get(key) ?? 0),
        salesCount: num(row?.sales),
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return points;
  }

  if (granularity === 'hour') {
    const keys = [...salesMap.keys(), ...purchaseMap.keys()].sort();
    const firstHour = keys.length ? Number(keys[0].slice(11)) : 8;
    const lastHour = keys.length ? Number(keys[keys.length - 1].slice(11)) : 9;
    const points: DaySeriesPoint[] = [];
    for (let hour = firstHour; hour <= lastHour; hour += 1) {
      const stamp = new Date(period.from.getTime() + hour * 3_600_000);
      const key = `${dayKey(stamp)}T${String(hour).padStart(2, '0')}`;
      const row = salesMap.get(key);
      points.push({
        date: key,
        label: `${String(hour).padStart(2, '0')}:00`,
        revenue: Math.round(num(row?.revenue)),
        profit: Math.round(num(row?.revenue) - num(row?.cost)),
        purchases: Math.round(purchaseMap.get(key) ?? 0),
        salesCount: num(row?.sales),
      });
    }
    return points;
  }

  const points: DaySeriesPoint[] = [];
  for (let offset = 0; offset < period.days; offset += 1) {
    const day = addDays(period.from, offset);
    const key = dayKey(day);
    const row = salesMap.get(key);
    points.push({
      date: key,
      label: fmt(day, { day: '2-digit', month: 'short' }),
      revenue: Math.round(num(row?.revenue)),
      profit: Math.round(num(row?.revenue) - num(row?.cost)),
      purchases: Math.round(purchaseMap.get(key) ?? 0),
      salesCount: num(row?.sales),
    });
  }
  return points;
}

function assembleReport(
  bundle: ReportBundle,
  period: ResolvedPeriod,
  currency: string,
  topN: number,
  now: Date
): IntelligenceReport {
  const current = totalsFromBundle(bundle.current, bundle.currentPurchases, bundle.currentRestockUnits);
  const previous = totalsFromBundle(
    bundle.previous,
    bundle.previousPurchases,
    bundle.previousRestockUnits
  );

  const catalog = new Map(bundle.products.map((p) => [p.id, p]));
  const enrich = (row: ReportBundle['productSales'][number]): ProductInsight => {
    const product = catalog.get(row.id);
    return {
      id: row.id,
      name: product?.name ?? 'Unknown product',
      sku: product?.sku ?? '—',
      category: product?.category ?? null,
      quantity: num(row.quantity),
      revenue: Math.round(num(row.revenue)),
      cost: Math.round(num(row.cost)),
      profit: Math.round(num(row.revenue) - num(row.cost)),
      marginPct: pct(num(row.revenue) - num(row.cost), num(row.revenue)),
      stock: product?.stock ?? 0,
      shelf: product?.shelf ?? null,
    };
  };

  const sorted = [...bundle.productSales].sort((a, b) => num(b.revenue) - num(a.revenue));
  const top = sorted.slice(0, topN).map(enrich);
  const weak = sorted
    .map(enrich)
    .filter((item) => item.revenue > 0 && item.profit <= 0)
    .sort((a, b) => a.marginPct - b.marginPct || b.revenue - a.revenue)
    .slice(0, topN);

  const soldIds = new Set(bundle.productSales.map((row) => row.id));
  const lastSales = new Map(bundle.lastSales.map((row) => [row.id, row.lastSale]));
  const deadStock: DeadStockInsight[] = bundle.products
    .filter((p) => p.tracked && p.stock > 0 && !soldIds.has(p.id))
    .map((product) => {
      const lastSale = lastSales.get(product.id);
      return {
        id: product.id,
        name: product.name,
        sku: product.sku,
        category: product.category,
        quantity: product.stock,
        revenue: 0,
        cost: 0,
        profit: 0,
        marginPct: 0,
        stock: product.stock,
        shelf: product.shelf,
        daysSinceSold: lastSale
          ? Math.floor((period.to.getTime() - new Date(lastSale).getTime()) / DAY_MS)
          : null,
        stockValue: Math.round(product.stock * num(product.costPrice)),
      };
    })
    .sort((a, b) => b.stockValue - a.stockValue)
    .slice(0, topN);

  const tracked = bundle.products.filter((p) => p.tracked);
  const stockValue = Math.round(sumBy(tracked, (p) => p.stock * num(p.costPrice)));
  const unitsOnHand = sumBy(tracked, (p) => p.stock);
  const lowStock = tracked
    .filter((p) => p.stock > 0 && p.stock <= p.minStock)
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 8)
    .map((p) => ({
      name: p.name,
      sku: p.sku,
      quantity: p.stock,
      minStock: p.minStock,
      shelf: p.shelf,
    }));
  const outOfStock = tracked
    .filter((p) => p.stock <= 0)
    .slice(0, 8)
    .map((p) => ({ name: p.name, sku: p.sku, shelf: p.shelf }));
  const shelfCodes = new Set(
    tracked.map((p) => p.shelf?.trim()).filter((v): v is string => Boolean(v))
  );
  const unlocated = tracked.filter((p) => !p.shelf?.trim()).length;
  const inventory = { stockValue, unitsOnHand, lowStock, outOfStock, shelves: shelfCodes.size, unlocated };

  const lossByProduct = new Map<string, { name: string; sku: string; quantity: number; value: number }>();
  let lossQuantity = 0;
  let lossValue = 0;
  for (const movement of bundle.losses) {
    const units = Math.abs(num(movement.quantity));
    const value = units * num(movement.costPrice);
    lossQuantity += units;
    lossValue += value;
    const entry = lossByProduct.get(movement.sku) ?? {
      name: movement.name,
      sku: movement.sku,
      quantity: 0,
      value: 0,
    };
    entry.quantity += units;
    entry.value += value;
    lossByProduct.set(movement.sku, entry);
  }
  const losses: LossInsight = {
    quantity: lossQuantity,
    value: Math.round(lossValue),
    movements: bundle.losses.length,
    topProducts: [...lossByProduct.values()]
      .sort((a, b) => b.value - a.value)
      .slice(0, 5)
      .map((p) => ({ ...p, value: Math.round(p.value) })),
  };

  let outstanding = 0;
  let overdue = 0;
  let overdueInvoices = 0;
  const debtorMap = new Map<string, { amount: number; daysLate: number }>();
  for (const invoice of bundle.invoices) {
    const due = num(invoice.total) - num(invoice.paid);
    if (due <= 0) continue;
    outstanding += due;
    if (invoice.dueDate && new Date(invoice.dueDate) < now) {
      overdue += due;
      overdueInvoices += 1;
      const daysLate = Math.floor((now.getTime() - new Date(invoice.dueDate).getTime()) / DAY_MS);
      const name = invoice.customerName || 'Unknown customer';
      const entry = debtorMap.get(name) ?? { amount: 0, daysLate };
      entry.amount += due;
      entry.daysLate = Math.max(entry.daysLate, daysLate);
      debtorMap.set(name, entry);
    }
  }
  const receivables: ReceivablesInsight = {
    outstanding: Math.round(outstanding),
    overdue: Math.round(overdue),
    overdueInvoices,
    totalInvoices: bundle.invoices.length,
    topDebtors: [...debtorMap.entries()]
      .map(([name, value]) => ({ name, amount: Math.round(value.amount), daysLate: value.daysLate }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5),
  };

  const onlineOrders = {
    placed: bundle.orders.length,
    completed: bundle.orders.filter((o) => o.status === 'COMPLETED').length,
    pending: bundle.orders.filter((o) => o.status === 'PENDING' || o.status === 'CONFIRMED').length,
    value: Math.round(sumBy(bundle.orders, (o) => num(o.total))),
  };
  const staffActivity = bundle.staff
    .map((row) => ({
      name: row.name || 'Unknown',
      sales: num(row.sales),
      revenue: Math.round(num(row.revenue)),
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const closing = buildVerdict(period, current, currency);
  const focus = buildFocus({
    period,
    current,
    previous,
    top,
    weak,
    deadStock,
    inventory: { lowStock, outOfStock, unlocated },
    losses,
    receivables,
    onlineOrders,
    currency,
  });

  return {
    period: {
      preset: period.preset,
      label: period.label,
      shortLabel: period.shortLabel,
      from: period.from.toISOString(),
      to: period.to.toISOString(),
      days: period.days,
      isDay: period.isDay,
    },
    comparison: {
      label: period.isDay ? 'vs previous day' : `vs previous ${period.days} days`,
      from: period.previousFrom.toISOString(),
      to: period.previousTo.toISOString(),
    },
    currency,
    current,
    previous,
    deltas: {
      revenue: delta(current.revenue, previous.revenue),
      grossProfit: delta(current.grossProfit, previous.grossProfit),
      netCashMovement: delta(current.netCashMovement, previous.netCashMovement),
      unitsSold: delta(current.unitsSold, previous.unitsSold),
      salesCount: delta(current.salesCount, previous.salesCount),
      averageSale: delta(current.averageSale, previous.averageSale),
      grossMarginPct: delta(current.grossMarginPct, previous.grossMarginPct),
    },
    series: seriesFromBundle(bundle, period, period.days > 62 ? 'month' : period.isDay ? 'hour' : 'day'),
    closing,
    focus,
    products: { top, weak, deadStock },
    inventory,
    losses,
    receivables,
    onlineOrders,
    staffActivity,
    generatedAt: new Date().toISOString(),
  };
}

/** Public builder: one bundled query, with the older implementation as a fallback. */
export async function buildIntelligenceReport(
  period: ResolvedPeriod,
  db: Db = prisma,
  options: { currency?: string; topN?: number } = {}
): Promise<IntelligenceReport> {
  const currency = options.currency ?? 'TZS';
  const topN = options.topN ?? 6;
  const elapsedDays = period.isDay
    ? 1
    : Math.min(period.days, Math.max(1, Math.floor((Date.now() - period.from.getTime()) / DAY_MS) + 1));
  const comparableTo =
    elapsedDays < period.days ? new Date(period.from.getTime() + elapsedDays * DAY_MS) : period.to;
  const previousComparableTo =
    elapsedDays < period.days
      ? new Date(period.previousFrom.getTime() + elapsedDays * DAY_MS)
      : period.previousTo;

  try {
    const bundle = await fetchReportBundle(db, {
      from: period.from,
      to: period.to,
      previousFrom: period.previousFrom,
      previousTo: period.previousTo,
      comparableTo,
      previousComparableTo,
      granularity: period.days > 62 ? 'month' : period.isDay ? 'hour' : 'day',
      timeZone: LOCAL_TZ,
    });
    return assembleReport(bundle, period, currency, topN, new Date());
  } catch (error) {
    console.error('Bundled intelligence query failed; falling back:', error);
    return buildIntelligenceReportSlow(period, db, { currency, topN });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// VERDICT & FOCUS
// ─────────────────────────────────────────────────────────────────────────────

const money = (value: number, currency: string) =>
  `${currency} ${Math.round(value).toLocaleString('en-US')}`;

function buildVerdict(period: ResolvedPeriod, totals: MoneyTotals, currency: string): Verdict {
  const { revenue, grossProfit, netCashMovement, salesCount } = totals;
  
  // A one-day window is not always "today" — yesterday gets its own closing too.
  const scopeLabel = period.isDay
    ? period.label.startsWith('Today')
      ? 'Today'
      : period.shortLabel
    : `Over the last ${period.days} days`;

  if (salesCount === 0) {
    return {
      status: 'loss',
      headline: period.isDay ? `No sales recorded ${scopeLabel === 'Today' ? 'today' : `on ${scopeLabel}`}` : 'No sales in this period',
      detail: period.isDay
        ? 'The till did not ring. Before closing, establish why — a silent day is usually a process problem, not a market problem.'
        : 'There were no sales in this window. Check that staff are recording sales and that the POS is reachable.',
      cashPosition: netCashMovement,
    };
  }

  const marginNote =
    grossProfit > 0
      ? `Gross profit of ${money(grossProfit, currency)} at a ${totals.grossMarginPct}% margin`
      : `Gross loss of ${money(Math.abs(grossProfit), currency)} — goods are selling below cost`;

  const cashNote =
    netCashMovement >= 0
      ? `and ${money(netCashMovement, currency)} more came in than went out on stock.`
      : `but ${money(Math.abs(netCashMovement), currency)} more went out on stock than came in.`;

  if (grossProfit <= 0) {
    return {
      status: 'loss',
      headline: `${scopeLabel}: sales are not covering cost`,
      detail: `${marginNote}. ${cashNote} ${
        period.isDay ? 'Before closing, check pricing on the lines sold that day.' : 'Review pricing and purchasing before the next cycle.'
      }`,
      cashPosition: netCashMovement,
    };
  }

  if (totals.grossMarginPct < 10) {
    return {
      status: 'break_even',
      headline: `${scopeLabel}: thin margin (${totals.grossMarginPct}%)`,
      detail: `${marginNote}, ${cashNote} A margin under 10% leaves little room for overheads — look at cost prices and discounts.`,
      cashPosition: netCashMovement,
    };
  }

  return {
    status: 'profitable',
    headline: `${scopeLabel}: profitable at ${totals.grossMarginPct}% margin`,
    detail: `${marginNote}, ${cashNote}`,
    cashPosition: netCashMovement,
  };
}

interface FocusInput {
  period: ResolvedPeriod;
  current: MoneyTotals & { revenueToDate: number };
  previous: MoneyTotals & { revenueToDate: number };
  top: ProductInsight[];
  weak: ProductInsight[];
  deadStock: DeadStockInsight[];
  inventory: {
    lowStock: { name: string; sku: string; quantity: number; minStock: number; shelf: string | null }[];
    outOfStock: { name: string; sku: string; shelf: string | null }[];
    unlocated: number;
  };
  losses: LossInsight;
  receivables: ReceivablesInsight;
  onlineOrders: { placed: number; completed: number; pending: number; value: number };
  currency: string;
}

/**
 * Turns the report into a short, ordered list of things to act on.
 *
 * Ordering is by severity, so the first three items are what an owner should
 * look at if they only read the top of the page.
 */
function buildFocus(input: FocusInput): FocusItem[] {
  const { period, current, previous, top, weak, deadStock, inventory, losses, receivables, onlineOrders, currency } =
    input;
  const items: FocusItem[] = [];
  const min = (a: number, b: number) => Math.min(a, b);

  // 1. Sold-out items that were actually selling — the most expensive gap.
  const soldOutNames = new Set(inventory.outOfStock.map((p) => p.sku));
  const soldOutThatSold = top.filter((p) => soldOutNames.has(p.sku));
  if (soldOutThatSold.length) {
    items.push({
      severity: 'critical',
      title: `${soldOutThatSold.length} best-seller${soldOutThatSold.length === 1 ? '' : 's'} sold out`,
      detail: `${soldOutThatSold
        .map((p) => p.name)
        .slice(0, 3)
        .join(', ')} sold well in this period and now has no stock. Restock before more sales are lost.`,
      metric: money(sumBy(soldOutThatSold, (p) => p.revenue), currency),
    });
  }

  // 2. Products making a loss.
  if (weak.length) {
    const worst = weak[0];
    items.push({
      severity: 'critical',
      title: `${weak.length} product${weak.length === 1 ? '' : 's'} sold below cost`,
      detail: `Worst is ${worst.name}: ${money(worst.revenue, currency)} in sales at a ${worst.marginPct}% margin. Raise the price or stop selling it at this cost.`,
      metric: money(sumBy(weak, (p) => p.profit), currency),
    });
  }

  // 3. Revenue trend against the comparison window.
  //
  // Comparing a part-finished week against the whole previous week always reads
  // as a collapse, which is noise rather than signal. For multi-day windows,
  // compare like with like: the same number of days elapsed in both periods.
  const elapsedDays = period.isDay
    ? 1
    : Math.min(period.days, Math.max(1, Math.floor((Date.now() - period.from.getTime()) / DAY_MS) + 1));
  const partial = elapsedDays < period.days;
  // When the comparable stretch of the previous period was empty there is
  // nothing to compare against, so fall back to the full previous period.
  const canCompare = !partial || previous.revenueToDate > 0;
  const currentRevenue = canCompare && partial ? current.revenueToDate : current.revenue;
  const previousRevenue = canCompare && partial ? previous.revenueToDate : previous.revenue;
  const scopeNote = canCompare && partial
    ? ` in the first ${elapsedDays} day${elapsedDays === 1 ? '' : 's'}`
    : ' this period';
  const basisNote = canCompare && partial ? 'in the same stretch before' : 'before';

  if (previousRevenue > 0) {
    const change = ((currentRevenue - previousRevenue) / previousRevenue) * 100;
    if (change <= -15) {
      items.push({
        severity: 'warning',
        title: `Revenue down ${Math.abs(Math.round(change))}%`,
        detail: `${money(currentRevenue, currency)}${scopeNote} against ${money(
          previousRevenue,
          currency
        )} ${basisNote}. Check footfall, stock-outs and whether staff are closing sales.`,
        metric: money(currentRevenue - previousRevenue, currency),
      });
    } else if (change >= 15) {
      items.push({
        severity: 'good',
        title: `Revenue up ${Math.round(change)}%`,
        detail: `Up${scopeNote} against the ${canCompare && partial ? 'same stretch' : 'previous period'}. Make sure the stock behind your best sellers can keep up with it.`,
        metric: money(currentRevenue - previousRevenue, currency),
      });
    }
  }

  // 4. Cash conversion: stock bought is money locked up.
  if (current.purchases > 0 && current.netCashMovement < 0) {
    items.push({
      severity: 'warning',
      title: 'Stock spend is ahead of sales',
      detail: `Purchases of ${money(current.purchases, currency)} exceeded sales of ${money(
        current.revenue,
        currency
      )}. That is normal when building stock, but keep an eye on how fast it turns.`,
      metric: money(current.netCashMovement, currency),
    });
  }

  // 5. Losses.
  if (losses.value > 0) {
    items.push({
      severity: losses.value > current.grossProfit * 0.2 ? 'critical' : 'warning',
      title: `${money(losses.value, currency)} of stock lost`,
      detail: `${losses.quantity} unit${losses.quantity === 1 ? '' : 's'} written off via adjustments, cancellations or returns. Each one is paid for twice — once on purchase, once on the missing sale.`,
      metric: `${losses.quantity} units`,
    });
  }

  // 6. Dead stock.
  const deadValue = sumBy(deadStock, (p) => p.stockValue);
  if (deadValue > 0) {
    items.push({
      severity: 'warning',
      title: `${money(deadValue, currency)} tied up in items that did not sell`,
      detail: `${deadStock.length} product${deadStock.length === 1 ? '' : 's'} with stock on the shelf and no movement this period, led by ${deadStock[0].name}. Consider a promotion or a bundle to release the cash.`,
      metric: `${deadStock.length} products`,
    });
  }

  // 7. Receivables.
  if (receivables.overdue > 0) {
    items.push({
      severity: receivables.overdue > current.revenue ? 'critical' : 'warning',
      title: `${money(receivables.overdue, currency)} overdue`,
      detail: `${receivables.overdueInvoices} invoice${
        receivables.overdueInvoices === 1 ? '' : 's'
      } past due across ${receivables.topDebtors.length} customer${
        receivables.topDebtors.length === 1 ? '' : 's'
      }. Chase the oldest first — that is cash you have already earned.`,
      metric: money(receivables.overdue, currency),
    });
  }

  // 8. Low stock on things that sell.
  if (inventory.lowStock.length) {
    const selling = inventory.lowStock.filter((p) => top.some((t) => t.sku === p.sku));
    const target = selling.length ? selling : inventory.lowStock;
    items.push({
      severity: selling.length ? 'critical' : 'warning',
      title: `${inventory.lowStock.length} item${inventory.lowStock.length === 1 ? '' : 's'} at or below minimum`,
      detail: `${target
        .slice(0, 3)
        .map((p) => `${p.name} (${p.quantity} left${p.shelf ? `, ${p.shelf}` : ''})`)
        .join('; ')}. Reorder before the next rush.`,
      metric: `${inventory.lowStock.length} items`,
    });
  }

  // 9. Shelf discipline.
  if (inventory.unlocated > 0) {
    items.push({
      severity: 'opportunity',
      title: `${inventory.unlocated} product${inventory.unlocated === 1 ? '' : 's'} with no shelf`,
      detail: 'Stock without a shelf code is slow to find and easy to double-order. Set the location when receiving.',
      metric: `${inventory.unlocated} products`,
    });
  }

  // 10. Online orders.
  if (onlineOrders.pending > 0) {
    items.push({
      severity: 'opportunity',
      title: `${onlineOrders.pending} online order${onlineOrders.pending === 1 ? '' : 's'} waiting`,
      detail: `Worth ${money(onlineOrders.value, currency)}. Confirm and prepare them — slow handling is the quickest way to lose an online customer.`,
      metric: `${onlineOrders.pending} orders`,
    });
  }

  // 11. Concentrated revenue.
  if (top.length && current.revenue > 0) {
    const share = (top[0].revenue / current.revenue) * 100;
    if (share > 40) {
      items.push({
        severity: 'opportunity',
        title: `Revenue leans on ${top[0].name}`,
        detail: `${Math.round(share)}% of this period's sales come from one product. Protect its supply and build a second best-seller.`,
        metric: `${Math.round(share)}%`,
      });
    }
  }

  if (!items.length) {
    items.push({
      severity: 'good',
      title: 'Nothing needs urgent attention',
      detail: period.isDay
        ? 'Stock, margins and receivables all look healthy for today. Keep the shelves labelled and the books closed daily.'
        : 'Margins, stock and receivables are all in order for this window.',
    });
  }

  const order: Record<FocusItem['severity'], number> = {
    critical: 0,
    warning: 1,
    opportunity: 2,
    good: 3,
  };
  return items.sort((a, b) => order[a.severity] - order[b.severity]).slice(0, 8);
}

export { money as formatMoney, pct as percentOf };

// ─────────────────────────────────────────────────────────────────────────────
// CACHE
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A full report touches a dozen tables, which on the single-connection pooler
 * costs several seconds. Reports are read repeatedly (the UI refetches on tab
 * focus, the PDF reuses the same query) and only need to be second-accurate,
 * so cache per shop-period for a short window.
 */
const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { expires: number; report: IntelligenceReport }>();

const cacheKey = (period: ResolvedPeriod) =>
  [period.preset, period.from.toISOString(), period.to.toISOString()].join('|');

export async function getIntelligenceReport(
  period: ResolvedPeriod,
  db: Db = prisma,
  options: { currency?: string; topN?: number } = {}
): Promise<IntelligenceReport> {
  const key = cacheKey(period);
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.report;

  const report = await buildIntelligenceReport(period, db, options);
  cache.set(key, { expires: Date.now() + CACHE_TTL_MS, report });

  // Keep the map from growing without bound on a long-running process.
  if (cache.size > 40) {
    const now = Date.now();
    for (const [k, entry] of cache) if (entry.expires <= now) cache.delete(k);
  }
  return report;
}

/** Drops cached reports so the next request reflects a fresh sale straight away. */
export function invalidateIntelligenceCache(): void {
  cache.clear();
}
