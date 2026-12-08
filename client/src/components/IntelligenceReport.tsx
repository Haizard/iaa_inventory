import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area, Bar, CartesianGrid, ComposedChart, Line,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  ArrowDownRight, ArrowUpRight, ArrowsClockwise, CalendarBlank, CaretLeft, CaretRight,
  Download, Minus, Printer, Sparkle, Warning, CheckCircle, Lightbulb, XCircle,
} from '@phosphor-icons/react';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import type { FocusItem, IntelligenceReport, PeriodPreset } from '@/lib/report-types';
import { generateIntelligencePDF, printIntelligence } from '@/lib/pdf';

// ─────────────────────────────────────────────────────────────────────────────
// FORMATTING
// ─────────────────────────────────────────────────────────────────────────────

const PRESETS: { key: PeriodPreset; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This week' },
  { key: 'month', label: 'This month' },
  { key: 'quarter', label: 'This quarter' },
  { key: 'year', label: 'This year' },
];

const money = (value: number, currency = 'TZS') => {
  const abs = Math.abs(Math.round(value));
  const short =
    abs >= 1_000_000 ? `${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`
    : abs >= 10_000 ? `${(abs / 1_000).toFixed(abs >= 100_000 ? 0 : 1)}K`
    : abs.toLocaleString('en-US');
  return `${value < 0 ? '−' : ''}${currency} ${short}`;
};

const full = (value: number, currency = 'TZS') =>
  `${value < 0 ? '−' : ''}${currency} ${Math.abs(Math.round(value)).toLocaleString('en-US')}`;

const signedPct = (value: number | null) => (value === null ? '—' : `${value > 0 ? '+' : ''}${value}%`);

// ─────────────────────────────────────────────────────────────────────────────
// SMALL PIECES
// ─────────────────────────────────────────────────────────────────────────────

const tooltipStyle = {
  contentStyle: {
    background: 'rgba(12,18,45,0.96)',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: '12px',
    color: '#fff',
    fontSize: 12,
  },
  labelStyle: { color: 'rgba(255,255,255,0.6)', fontSize: 11 },
};

const SEVERITY: Record<FocusItem['severity'], { icon: React.ElementType; ring: string; text: string; label: string }> = {
  critical: { icon: XCircle,       ring: 'border-red-500/40 bg-red-500/10',      text: 'text-red-300',     label: 'Act now' },
  warning:  { icon: Warning,       ring: 'border-amber-500/40 bg-amber-500/10',  text: 'text-amber-300',   label: 'Watch' },
  opportunity: { icon: Lightbulb,  ring: 'border-blue-500/40 bg-blue-500/10',    text: 'text-blue-300',    label: 'Opportunity' },
  good:     { icon: CheckCircle,   ring: 'border-emerald-500/40 bg-emerald-500/10', text: 'text-emerald-300', label: 'Good' },
};

function KpiCard({
  label, value, delta, hint, tone = 'neutral',
}: {
  label: string;
  value: string;
  delta?: { pct: number | null; direction: 'up' | 'down' | 'flat' };
  hint?: string;
  tone?: 'neutral' | 'good' | 'bad';
}) {
  const DeltaIcon = delta?.direction === 'up' ? ArrowUpRight : delta?.direction === 'down' ? ArrowDownRight : Minus;
  // Rising revenue is good; rising spending is not. Callers set the tone.
  const deltaTone =
    !delta || delta.direction === 'flat' || tone === 'neutral'
      ? 'text-white/40'
      : (delta.direction === 'up') === (tone === 'good')
        ? 'text-emerald-400'
        : 'text-red-400';

  return (
    <div className="glass rounded-2xl p-4">
      <p className="text-[11px] uppercase tracking-wide text-white/40 font-semibold">{label}</p>
      <p className="text-xl font-bold text-white mt-1.5 leading-tight">{value}</p>
      <div className="flex items-center gap-2 mt-1.5">
        {delta && (
          <span className={cn('flex items-center gap-0.5 text-xs font-semibold', deltaTone)}>
            <DeltaIcon className="h-3.5 w-3.5" />
            {delta.pct === null ? (delta.direction === 'flat' ? '0%' : 'new') : signedPct(delta.pct)}
          </span>
        )}
        {hint && <span className="text-[11px] text-white/35 truncate">{hint}</span>}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN
// ─────────────────────────────────────────────────────────────────────────────

export default function IntelligenceReportView() {
  const [preset, setPreset] = useState<PeriodPreset>('today');
  const [customFrom, setCustomFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10));

  const params = preset === 'custom'
    ? { period: 'custom', from: customFrom, to: customTo }
    : { period: preset };

  const { data, isLoading, isFetching, refetch, error } = useQuery<IntelligenceReport>({
    queryKey: ['report-intelligence', params.period, (params as any).from, (params as any).to],
    queryFn: () => api.get('/reports/intelligence', { params }).then((r) => r.data),
    // A full report is an expensive query; do not hammer it on window focus.
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const currency = data?.currency ?? 'TZS';
  const verdict = data?.closing;

  const verdictTone = verdict?.status === 'profitable'
    ? { ring: 'border-emerald-500/30 bg-emerald-500/10', icon: CheckCircle, text: 'text-emerald-300' }
    : verdict?.status === 'break_even'
      ? { ring: 'border-amber-500/30 bg-amber-500/10', icon: Warning, text: 'text-amber-300' }
      : { ring: 'border-red-500/30 bg-red-500/10', icon: XCircle, text: 'text-red-300' };

  const chartData = useMemo(() => data?.series ?? [], [data]);

  if (error) {
    return (
      <div className="glass rounded-2xl p-8 text-center">
        <Warning className="h-8 w-8 text-amber-400 mx-auto" />
        <p className="text-white font-semibold mt-3">Could not load the report</p>
        <p className="text-sm text-white/50 mt-1">{(error as any)?.response?.data?.message ?? 'Please try again.'}</p>
        <button onClick={() => refetch()} className="btn-glow mt-4 px-4 h-9 rounded-xl text-sm font-semibold text-white">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">

      {/* ── period switch ───────────────────────────────────────────────── */}
      <div className="glass rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-white/40 mr-1">
            <CalendarBlank className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">Period</span>
          </div>
          {PRESETS.map((p) => (
            <button
              key={p.key}
              onClick={() => setPreset(p.key)}
              className={cn(
                'px-3.5 h-9 rounded-xl text-sm font-semibold transition-all',
                preset === p.key ? 'btn-glow text-white' : 'text-white/50 hover:text-white bg-white/5 hover:bg-white/10'
              )}
            >
              {p.label}
            </button>
          ))}
          <button
            onClick={() => setPreset('custom')}
            className={cn(
              'px-3.5 h-9 rounded-xl text-sm font-semibold transition-all',
              preset === 'custom' ? 'btn-glow text-white' : 'text-white/50 hover:text-white bg-white/5 hover:bg-white/10'
            )}
          >
            Custom
          </button>

          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => refetch()}
              className="flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-semibold text-white/60 hover:text-white bg-white/5 hover:bg-white/10 transition-all"
              title="Recalculate"
            >
              <ArrowsClockwise className={cn('h-4 w-4', isFetching && 'animate-spin')} />
              Refresh
            </button>
            {data && (
              <>
                <button
                  onClick={() => generateIntelligencePDF(data)}
                  className="flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-semibold text-white bg-white/10 hover:bg-white/15 transition-all"
                >
                  <Download className="h-4 w-4" /> PDF
                </button>
                <button
                  onClick={() => printIntelligence(data)}
                  className="flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-semibold text-white bg-white/10 hover:bg-white/15 transition-all"
                >
                  <Printer className="h-4 w-4" /> Print
                </button>
              </>
            )}
          </div>
        </div>

        {preset === 'custom' && (
          <div className="flex flex-wrap items-end gap-3 mt-3 pt-3 border-t border-white/10">
            <div>
              <label className="text-xs font-medium text-white/60 mb-1.5 block">From</label>
              <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)}
                className="input-glass h-10 w-40 rounded-xl px-3 text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-white/60 mb-1.5 block">To</label>
              <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)}
                className="input-glass h-10 w-40 rounded-xl px-3 text-sm" />
            </div>
            <p className="text-[11px] text-white/35 pb-2.5">Both days are included.</p>
          </div>
        )}
      </div>

      {isLoading || !data ? (
        <div className="flex flex-col items-center justify-center py-24 gap-3">
          <div className="h-9 w-9 rounded-full border-2 border-blue-500/30 border-t-blue-400 animate-spin" />
          <p className="text-sm text-white/40">Reading the books…</p>
        </div>
      ) : (
        <>
          {/* ── business closing verdict ─────────────────────────────────── */}
          <div className={cn('rounded-2xl border p-5', verdictTone.ring)}>
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-black/20 p-2.5 shrink-0">
                <verdictTone.icon className={cn('h-6 w-6', verdictTone.text)} />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-white leading-tight">{verdict?.headline}</h2>
                  <span className="text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-md bg-black/25 text-white/60">
                    {data.period.isDay ? 'Day close' : `${data.period.days}-day close`}
                  </span>
                </div>
                <p className="text-sm text-white/60 mt-1">{data.period.label}</p>
                <p className="text-sm text-white/75 mt-2 leading-relaxed">{verdict?.detail}</p>
                <p className="text-xs text-white/40 mt-2">
                  Compared with {data.comparison.label}
                </p>
              </div>
            </div>
          </div>

          {/* ── KPI grid ─────────────────────────────────────────────────── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard label="Revenue" value={full(data.current.revenue, currency)} delta={data.deltas.revenue} tone="good" hint="vs previous" />
            <KpiCard label="Gross profit" value={full(data.current.grossProfit, currency)} delta={data.deltas.grossProfit} tone="good" hint={`${data.current.grossMarginPct}% margin`} />
            <KpiCard label="Cash movement" value={full(data.current.netCashMovement, currency)} delta={data.deltas.netCashMovement} tone="good" hint="sales − stock spend" />
            <KpiCard label="Purchases" value={full(data.current.purchases, currency)} hint="stock bought in" />
            <KpiCard label="Sales" value={`${data.current.salesCount}`} delta={data.deltas.salesCount} tone="good" hint="transactions" />
            <KpiCard label="Units sold" value={`${data.current.unitsSold}`} delta={data.deltas.unitsSold} tone="good" hint="items out the door" />
            <KpiCard label="Average sale" value={full(data.current.averageSale, currency)} delta={data.deltas.averageSale} tone="good" hint="per transaction" />
            <KpiCard label="Stock on hand" value={full(data.inventory.stockValue, currency)} hint={`${data.inventory.unitsOnHand.toLocaleString()} units`} />
          </div>

          {/* ── chart ────────────────────────────────────────────────────── */}
          <div className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-bold text-white">
                  {data.period.isDay ? 'Sales through the day' : 'Revenue, profit and stock spend'}
                </h3>
                <p className="text-xs text-white/40 mt-0.5">
                  {data.period.isDay ? 'When the money came in, hour by hour' : 'Each point is one day, or one month on long ranges'}
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-white/50">
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-400" /> Revenue</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Profit</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" /> Purchases</span>
              </div>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 5, right: 5, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                  <YAxis tick={{ fill: 'rgba(255,255,255,0.35)', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => money(v, '').replace('−', '-')} />
                  <Tooltip
                    {...tooltipStyle}
                    formatter={(value: any, name: any) => [full(Number(value), currency), String(name)]}
                  />
                  <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#60a5fa" strokeWidth={2} fill="url(#revFill)" />
                  <Bar dataKey="purchases" name="Purchases" fill="rgba(245,158,11,0.55)" radius={[3, 3, 0, 0]} maxBarSize={28} />
                  <Line type="monotone" dataKey="profit" name="Profit" stroke="#34d399" strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* ── what to focus on ─────────────────────────────────────────── */}
          <div className="glass rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Sparkle className="h-4 w-4 text-blue-400" />
              <h3 className="text-sm font-bold text-white">What to focus on</h3>
              <span className="text-[11px] text-white/35">{data.focus.length} item{data.focus.length === 1 ? '' : 's'}, most urgent first</span>
            </div>
            {data.focus.length === 0 ? (
              <p className="text-sm text-white/45 py-6 text-center">Nothing needs attention in this period. Keep doing what you are doing.</p>
            ) : (
              <div className="space-y-2">
                {data.focus.map((item, i) => {
                  const style = SEVERITY[item.severity];
                  return (
                    <div key={i} className={cn('flex items-start gap-3 rounded-xl border p-3', style.ring)}>
                      <style.icon className={cn('h-5 w-5 shrink-0 mt-0.5', style.text)} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-white">{item.title}</p>
                          <span className={cn('text-[9px] uppercase tracking-wider font-bold px-1.5 py-0.5 rounded bg-black/25', style.text)}>
                            {style.label}
                          </span>
                        </div>
                        <p className="text-xs text-white/60 mt-1 leading-relaxed">{item.detail}</p>
                      </div>
                      {item.metric && (
                        <span className="text-xs font-bold text-white/70 whitespace-nowrap">{item.metric}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ── product movement ─────────────────────────────────────────── */}
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="glass rounded-2xl p-5">
              <h3 className="text-sm font-bold text-white mb-3">What sold</h3>
              {data.products.top.length === 0 ? (
                <p className="text-sm text-white/40 py-6 text-center">No sales in this period.</p>
              ) : (
                <div className="space-y-2.5">
                  {data.products.top.map((p) => {
                    const best = data.products.top[0].revenue || 1;
                    return (
                      <div key={p.id}>
                        <div className="flex items-center justify-between text-xs mb-1 gap-3">
                          <span className="text-white/85 font-medium truncate">{p.name}</span>
                          <span className="text-white/50 whitespace-nowrap">{p.quantity} × · {money(p.revenue, currency)}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                          <div className="h-full rounded-full bg-blue-400/70" style={{ width: `${Math.max(3, (p.revenue / best) * 100)}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="glass rounded-2xl p-5">
              <h3 className="text-sm font-bold text-white mb-1">What didn't move</h3>
              <p className="text-xs text-white/40 mb-3">
                {money(data.products.deadStock.reduce((s, p) => s + p.stockValue, 0), currency)} sitting on the shelf
              </p>
              {data.products.deadStock.length === 0 ? (
                <p className="text-sm text-white/40 py-6 text-center">Everything with stock sold at least once. Good turnover.</p>
              ) : (
                <div className="space-y-2">
                  {data.products.deadStock.slice(0, 6).map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-xs gap-3">
                      <div className="min-w-0">
                        <p className="text-white/85 font-medium truncate">{p.name}</p>
                        <p className="text-white/35">
                          {p.shelf ? `${p.shelf} · ` : ''}
                          {p.daysSinceSold === null ? 'never sold' : `last sold ${p.daysSinceSold}d ago`}
                        </p>
                      </div>
                      <span className="text-white/50 whitespace-nowrap">{p.quantity} in stock</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ── balances & operations ────────────────────────────────────── */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="glass rounded-2xl p-4">
              <p className="text-[11px] uppercase tracking-wide text-white/40 font-semibold">Stock losses</p>
              <p className="text-lg font-bold text-white mt-1">{full(data.losses.value, currency)}</p>
              <p className="text-[11px] text-white/40 mt-1">{data.losses.quantity} units · {data.losses.movements} write-offs</p>
            </div>
            <div className="glass rounded-2xl p-4">
              <p className="text-[11px] uppercase tracking-wide text-white/40 font-semibold">Owed to you</p>
              <p className="text-lg font-bold text-white mt-1">{full(data.receivables.outstanding, currency)}</p>
              <p className={cn('text-[11px] mt-1', data.receivables.overdue > 0 ? 'text-amber-300' : 'text-white/40')}>
                {data.receivables.overdue > 0
                  ? `${full(data.receivables.overdue, currency)} overdue (${data.receivables.overdueInvoices})`
                  : 'Nothing overdue'}
              </p>
            </div>
            <div className="glass rounded-2xl p-4">
              <p className="text-[11px] uppercase tracking-wide text-white/40 font-semibold">Online orders</p>
              <p className="text-lg font-bold text-white mt-1">{data.onlineOrders.placed}</p>
              <p className="text-[11px] text-white/40 mt-1">
                {data.onlineOrders.pending} waiting · {data.onlineOrders.completed} completed
              </p>
            </div>
            <div className="glass rounded-2xl p-4">
              <p className="text-[11px] uppercase tracking-wide text-white/40 font-semibold">Shelves</p>
              <p className="text-lg font-bold text-white mt-1">{data.inventory.shelves}</p>
              <p className={cn('text-[11px] mt-1', data.inventory.unlocated > 0 ? 'text-amber-300' : 'text-white/40')}>
                {data.inventory.unlocated} products unlocated
              </p>
            </div>
          </div>

          {data.staffActivity.length > 0 && (
            <div className="glass rounded-2xl p-5">
              <h3 className="text-sm font-bold text-white mb-3">Who sold</h3>
              <div className="space-y-2">
                {data.staffActivity.map((s) => (
                  <div key={s.name} className="flex items-center justify-between text-sm">
                    <span className="text-white/80">{s.name}</span>
                    <span className="text-white/45 text-xs">{s.sales} sale{s.sales === 1 ? '' : 's'} · {money(s.revenue, currency)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <p className="text-[11px] text-white/30 text-center pb-2 flex items-center justify-center gap-1">
            <CaretLeft className="h-4 w-4" /> Generated {new Date(data.generatedAt).toLocaleString()} <CaretRight className="h-4 w-4" />
          </p>
        </>
      )}
    </div>
  );
}
