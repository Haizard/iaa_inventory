// Types mirroring `server/src/lib/report-engine.ts`.
//
// Kept by hand rather than generated so the client can see what the report
// contains at a glance. If the engine's shape changes, this file has to change
// with it — the endpoint is plain JSON with no runtime validation.

export type PeriodPreset = 'today' | 'yesterday' | 'week' | 'month' | 'quarter' | 'year' | 'custom';

export interface Delta {
  /** Percentage change against the comparison window; null when the base was 0. */
  pct: number | null;
  abs: number;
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
  /** Revenue in the elapsed stretch only, for like-for-like comparison. */
  revenueToDate: number;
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
  stock?: number;
  shelf?: string | null;
}

export interface DeadStockInsight extends ProductInsight {
  daysSinceSold: number | null;
  stockValue: number;
}

export interface FocusItem {
  severity: 'critical' | 'warning' | 'opportunity' | 'good';
  title: string;
  detail: string;
  metric?: string;
}

export interface Verdict {
  status: 'profitable' | 'break_even' | 'loss';
  headline: string;
  detail: string;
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
  comparison: { label: string; from: string; to: string };
  currency: string;
  current: MoneyTotals;
  previous: MoneyTotals;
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
  losses: {
    quantity: number;
    value: number;
    movements: number;
    topProducts: { name: string; sku: string; quantity: number; value: number }[];
  };
  receivables: {
    outstanding: number;
    overdue: number;
    overdueInvoices: number;
    totalInvoices: number;
    topDebtors: { name: string; amount: number; daysLate: number }[];
  };
  onlineOrders: { placed: number; completed: number; pending: number; value: number };
  staffActivity: { name: string; sales: number; revenue: number }[];
  generatedAt: string;
}
