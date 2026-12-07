import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ShoppingBag,
  MagnifyingGlass,
  CheckCircle,
  Package,
  Truck,
  XCircle,
  Warning,
} from '@phosphor-icons/react';
import api from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import { usePermissions } from '@/hooks/use-permissions';

interface OrderItem {
  id: string;
  name: string;
  sku: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

interface Order {
  id: string;
  reference: string;
  status: string;
  fulfilment: 'PICKUP' | 'DELIVERY';
  subtotal: number;
  totalAmount: number;
  currency: string;
  deliveryName: string | null;
  deliveryPhone: string | null;
  deliveryAddress: string | null;
  notes: string | null;
  createdAt: string;
  customer: { id: string; name: string; email: string | null; phone: string | null };
  items: OrderItem[];
}

const STATUS_META: Record<string, { label: string; style: string }> = {
  PENDING: { label: 'Pending', style: 'bg-amber-500/15 text-amber-300 border-amber-400/25' },
  CONFIRMED: { label: 'Confirmed', style: 'bg-blue-500/15 text-blue-300 border-blue-400/25' },
  PREPARING: { label: 'Preparing', style: 'bg-violet-500/15 text-violet-300 border-violet-400/25' },
  READY: { label: 'Ready', style: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/25' },
  COMPLETED: { label: 'Completed', style: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25' },
  CANCELLED: { label: 'Cancelled', style: 'bg-white/8 text-white/40 border-white/15' },
};

/** The next steps an order can take, mirroring the server's transition map. */
const NEXT_STEPS: Record<string, { status: string; label: string; icon: any; primary?: boolean }[]> = {
  PENDING: [
    { status: 'CONFIRMED', label: 'Confirm order', icon: CheckCircle, primary: true },
    { status: 'CANCELLED', label: 'Cancel', icon: XCircle },
  ],
  CONFIRMED: [
    { status: 'PREPARING', label: 'Start preparing', icon: Package, primary: true },
    { status: 'CANCELLED', label: 'Cancel', icon: XCircle },
  ],
  PREPARING: [
    { status: 'READY', label: 'Mark ready', icon: Truck, primary: true },
    { status: 'CANCELLED', label: 'Cancel', icon: XCircle },
  ],
  READY: [
    { status: 'COMPLETED', label: 'Complete & deduct stock', icon: CheckCircle, primary: true },
    { status: 'CANCELLED', label: 'Cancel', icon: XCircle },
  ],
  COMPLETED: [],
  CANCELLED: [],
};

const FILTERS = ['ALL', 'PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED'];

export default function OrdersPage() {
  const qc = useQueryClient();
  const perms = usePermissions();
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const { data: orders = [], isLoading } = useQuery<Order[]>({
    queryKey: ['orders', filter, search],
    queryFn: () =>
      api
        .get('/orders', {
          params: {
            status: filter === 'ALL' ? undefined : filter,
            search: search || undefined,
          },
        })
        .then((r) => r.data),
  });

  const { data: summary } = useQuery<{ counts: Record<string, number>; open: number }>({
    queryKey: ['orders-summary'],
    queryFn: () => api.get('/orders/summary').then((r) => r.data),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['orders'] });
    qc.invalidateQueries({ queryKey: ['orders-summary'] });
    qc.invalidateQueries({ queryKey: ['products'] });
  };

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/orders/${id}/status`, { status }),
    onSuccess: (res: any) => {
      invalidate();
      const shortages = res.data?.shortages ?? [];
      if (shortages.length) {
        toast({
          title: 'Order completed — some stock was short',
          description: shortages
            .map((s: any) => `${s.name}: ordered ${s.ordered}, had ${s.available}`)
            .join(' · '),
          variant: 'destructive',
        });
      } else {
        toast({ title: `Order ${String(res.data?.status ?? '').toLowerCase()}` });
      }
    },
    onError: (err: any) =>
      toast({ title: err.response?.data?.message || 'Error', variant: 'destructive' }),
  });

  const counts = summary?.counts ?? {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Orders</h1>
        <p className="mt-0.5 text-xs text-white/50">
          Orders placed by customers on the website and portal
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: 'Awaiting confirmation', value: counts.PENDING ?? 0, tone: 'glass-amber', color: 'text-amber-300' },
          { label: 'In progress', value: (counts.CONFIRMED ?? 0) + (counts.PREPARING ?? 0), tone: 'glass-blue', color: 'text-blue-300' },
          { label: 'Ready to collect', value: counts.READY ?? 0, tone: 'glass-violet', color: 'text-violet-300' },
          { label: 'Completed', value: counts.COMPLETED ?? 0, tone: 'glass-emerald', color: 'text-emerald-300' },
        ].map((card) => (
          <div key={card.label} className={`glass ${card.tone} rounded-2xl p-4`}>
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-white/8">
              <ShoppingBag size={17} weight="bold" className={card.color} />
            </div>
            <p className="text-xl font-bold leading-none text-white">{card.value}</p>
            <p className="mt-2 text-[10px] font-semibold uppercase tracking-widest text-white/40">
              {card.label}
            </p>
          </div>
        ))}
      </div>

      <div className="glass flex flex-wrap items-center gap-3 rounded-2xl p-4">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((option) => (
            <button
              key={option}
              onClick={() => setFilter(option)}
              className={`h-8 rounded-xl px-3 text-xs font-semibold transition-all ${
                filter === option
                  ? 'bg-white/15 text-white'
                  : 'text-white/45 hover:bg-white/8 hover:text-white/80'
              }`}
            >
              {option === 'ALL' ? 'All' : STATUS_META[option].label}
              {option !== 'ALL' && counts[option] ? ` (${counts[option]})` : ''}
            </button>
          ))}
        </div>
        <div className="relative ml-auto w-full max-w-xs">
          <MagnifyingGlass
            size={16}
            weight="bold"
            className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30"
          />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Reference, customer, phone…"
            className="input-glass h-9 w-full rounded-xl pl-9 pr-3 text-sm"
          />
        </div>
      </div>

      <div className="glass overflow-hidden rounded-2xl">
        {isLoading ? (
          <div className="flex justify-center py-16">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500/30 border-t-blue-400" />
          </div>
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-white/25">
            <ShoppingBag size={44} weight="bold" className="mb-3 opacity-40" />
            <p className="text-sm">No orders in this view</p>
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {orders.map((order) => {
              const expanded = openId === order.id;
              const meta = STATUS_META[order.status] ?? STATUS_META.PENDING;
              const steps = NEXT_STEPS[order.status] ?? [];

              return (
                <div key={order.id}>
                  <button
                    onClick={() => setOpenId(expanded ? null : order.id)}
                    className="flex w-full flex-wrap items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-white/4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-blue-300">{order.reference}</span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${meta.style}`}
                        >
                          {meta.label}
                        </span>
                        <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/40">
                          {order.fulfilment}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm text-white/75">
                        {order.customer?.name ?? 'Customer'}
                        <span className="text-white/35">
                          {' · '}
                          {order.items.length} item{order.items.length === 1 ? '' : 's'}
                        </span>
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-white">
                        {formatCurrency(order.totalAmount)}
                      </p>
                      <p className="text-[11px] text-white/30">{formatDate(order.createdAt)}</p>
                    </div>
                  </button>

                  {expanded && (
                    <div className="border-t border-white/5 bg-black/20 px-5 py-4">
                      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
                        <div>
                          <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-white/30">
                            Items
                          </p>
                          <div className="space-y-1.5">
                            {order.items.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-3 rounded-lg bg-white/4 px-3 py-2"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-sm text-white/80">{item.name}</p>
                                  <p className="text-[11px] text-white/35">{item.sku}</p>
                                </div>
                                <div className="shrink-0 text-right">
                                  <p className="text-sm text-white/70">
                                    {item.quantity} {item.unit} × {formatCurrency(item.unitPrice)}
                                  </p>
                                  <p className="text-[11px] font-semibold text-emerald-300/80">
                                    {formatCurrency(item.subtotal)}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                          <div className="mt-3 flex items-center justify-between border-t border-white/8 pt-2">
                            <span className="text-xs font-semibold uppercase tracking-widest text-white/40">
                              Total
                            </span>
                            <span className="text-base font-bold text-white">
                              {formatCurrency(order.totalAmount)}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2 text-xs text-white/55">
                          <p className="text-[10px] font-bold uppercase tracking-widest text-white/30">
                            {order.fulfilment === 'DELIVERY' ? 'Delivery' : 'Collection'}
                          </p>
                          <p className="text-white/75">{order.deliveryName ?? order.customer?.name}</p>
                          {order.deliveryPhone && <p>{order.deliveryPhone}</p>}
                          {order.deliveryAddress && <p>{order.deliveryAddress}</p>}
                          {order.customer?.email && (
                            <p className="text-white/35">{order.customer.email}</p>
                          )}
                          {order.notes && (
                            <p className="mt-2 rounded-lg border border-white/8 bg-white/4 px-3 py-2 text-white/60">
                              “{order.notes}”
                            </p>
                          )}
                        </div>
                      </div>

                      {steps.length > 0 && perms.canCreateSale && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          {steps.map((step) => (
                            <button
                              key={step.status}
                              onClick={() =>
                                statusMutation.mutate({ id: order.id, status: step.status })
                              }
                              disabled={statusMutation.isPending}
                              className={
                                step.primary
                                  ? 'btn-glow flex h-8 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-white disabled:opacity-50'
                                  : 'flex h-8 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-xs font-semibold text-white/50 transition-all hover:border-rose-400/30 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50'
                              }
                            >
                              <step.icon size={14} weight="bold" /> {step.label}
                            </button>
                          ))}
                          {order.status === 'READY' && (
                            <span className="flex items-center gap-1.5 text-[11px] text-white/35">
                              <Warning size={13} /> Completing deducts the stock
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
