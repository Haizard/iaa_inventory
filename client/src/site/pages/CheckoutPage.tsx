import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle,
  MapPin,
  Package,
  ShoppingBag,
  Truck,
  Warning,
} from '@phosphor-icons/react';
import customerApi, { CUSTOMER_TOKEN_KEY } from '@/lib/customer-api';
import { useCustomerAuthStore } from '@/store/customer-auth.store';
import { cartTotal, useCartStore } from '@/site/lib/cart';
import { formatPrice } from '@/site/lib/store';

interface PlacedOrder {
  reference: string;
  totalAmount: number;
  currency: string;
  fulfilment: string;
}

export default function CheckoutPage() {
  const { lines, clear } = useCartStore();
  const customer = useCustomerAuthStore((s) => s.customer);

  const [loggedIn, setLoggedIn] = useState(false);
  const [fulfilment, setFulfilment] = useState<'PICKUP' | 'DELIVERY'>('PICKUP');
  const [form, setForm] = useState({
    deliveryName: '',
    deliveryPhone: '',
    deliveryAddress: '',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);

  useEffect(() => {
    setLoggedIn(Boolean(localStorage.getItem(CUSTOMER_TOKEN_KEY)));
  }, []);

  useEffect(() => {
    if (!customer) return;
    setForm((current) => ({
      ...current,
      deliveryName: current.deliveryName || customer.name || '',
      deliveryPhone: current.deliveryPhone || customer.phone || '',
      deliveryAddress: current.deliveryAddress || customer.address || '',
    }));
  }, [customer]);

  const total = cartTotal(lines);
  const currency = lines[0]?.currency ?? 'TZS';

  const update = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const itemCount = useMemo(
    () => lines.reduce((sum, line) => sum + line.quantity, 0),
    [lines]
  );

  const placeOrder = async (event: React.FormEvent) => {
    event.preventDefault();
    if (lines.length === 0) return;

    setSubmitting(true);
    setError(null);

    try {
      const response = await customerApi.post('/customer-portal/orders', {
        items: lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
        fulfilment,
        deliveryName: form.deliveryName || undefined,
        deliveryPhone: form.deliveryPhone || undefined,
        deliveryAddress: fulfilment === 'DELIVERY' ? form.deliveryAddress : undefined,
        notes: form.notes || undefined,
      });

      setPlaced({
        reference: response.data.reference,
        totalAmount: response.data.totalAmount,
        currency: response.data.currency,
        fulfilment: response.data.fulfilment,
      });
      clear();
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          'We could not place the order. Please try again or call +255 712 000 000.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (placed) {
    return (
      <div className="site-container py-16">
        <div className="mx-auto max-w-xl rounded-3xl border border-emerald-400/25 bg-emerald-400/8 p-8 text-center">
          <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20">
            <CheckCircle size={28} weight="bold" className="text-emerald-300" />
          </span>
          <h1 className="text-2xl font-bold text-white">Order received</h1>
          <p className="mt-2 text-sm text-white/55">
            Thank you. Our team will confirm your order shortly and call you if anything is unclear.
          </p>
          <p className="mt-5 rounded-xl border border-white/10 bg-black/25 px-4 py-3 font-mono text-sm font-bold text-emerald-200">
            {placed.reference}
          </p>
          <p className="mt-2 text-xs text-white/40">
            {formatPrice(placed.totalAmount, placed.currency)} ·{' '}
            {placed.fulfilment === 'DELIVERY' ? 'Delivery' : 'Collection'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/portal"
              className="btn-brand rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
            >
              Track my orders
            </Link>
            <Link
              to="/products"
              className="rounded-xl border border-white/12 px-5 py-2.5 text-sm font-semibold text-white/70 transition-all hover:bg-white/8 hover:text-white"
            >
              Keep shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="site-container py-20 text-center">
        <ShoppingBag size={48} weight="bold" className="mx-auto mb-4 text-white/15" />
        <h1 className="text-xl font-bold text-white">Your cart is empty</h1>
        <p className="mt-2 text-sm text-white/45">Add a few products and come back to check out.</p>
        <Link
          to="/products"
          className="btn-brand mt-6 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
        >
          Browse products <ArrowRight size={15} weight="bold" />
        </Link>
      </div>
    );
  }

  if (!loggedIn) {
    return (
      <div className="site-container py-16">
        <div className="mx-auto max-w-lg rounded-3xl border border-white/10 bg-white/4 p-8 text-center">
          <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand/15 text-brand-light">
            <ShoppingBag size={22} weight="bold" />
          </span>
          <h1 className="text-xl font-bold text-white">Sign in to place your order</h1>
          <p className="mt-2 text-sm leading-relaxed text-white/50">
            We keep every order on your account so you can track it. Your cart is saved while you
            sign in.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/portal/login?next=/checkout"
              className="btn-brand rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
            >
              Sign in
            </Link>
            <Link
              to="/portal/register"
              className="rounded-xl border border-white/12 px-5 py-2.5 text-sm font-semibold text-white/70 transition-all hover:bg-white/8 hover:text-white"
            >
              Create an account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="site-container py-12">
      <h1 className="text-2xl font-bold text-white">Checkout</h1>
      <p className="mt-1 text-sm text-white/45">
        {itemCount} item{itemCount === 1 ? '' : 's'} · {formatPrice(total, currency)}
      </p>

      <form onSubmit={placeOrder} className="mt-8 grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="space-y-5">
          {/* fulfilment */}
          <div className="rounded-2xl border border-white/10 bg-white/4 p-5">
            <h2 className="text-sm font-bold text-white">How would you like it?</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {[
                { key: 'PICKUP' as const, label: 'Collect from the yard', icon: Package, note: 'Njiro Road, Arusha' },
                { key: 'DELIVERY' as const, label: 'Deliver to me', icon: Truck, note: 'We call to confirm the fee' },
              ].map((option) => (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setFulfilment(option.key)}
                  className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-all ${
                    fulfilment === option.key
                      ? 'border-brand/50 bg-brand/12'
                      : 'border-white/10 hover:border-white/25'
                  }`}
                >
                  <option.icon
                    size={18}
                    weight="bold"
                    className={fulfilment === option.key ? 'text-brand-light' : 'text-white/40'}
                  />
                  <span>
                    <span className="block text-sm font-semibold text-white">{option.label}</span>
                    <span className="block text-[11px] text-white/40">{option.note}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* details */}
          <div className="rounded-2xl border border-white/10 bg-white/4 p-5">
            <h2 className="text-sm font-bold text-white">Your details</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-[11px] font-medium text-white/55">Name</span>
                <input
                  value={form.deliveryName}
                  onChange={update('deliveryName')}
                  className="input-glass h-10 w-full rounded-xl px-3 text-sm"
                  placeholder="Who should we ask for?"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[11px] font-medium text-white/55">Phone</span>
                <input
                  value={form.deliveryPhone}
                  onChange={update('deliveryPhone')}
                  className="input-glass h-10 w-full rounded-xl px-3 text-sm"
                  placeholder="+255 …"
                />
              </label>
            </div>

            {fulfilment === 'DELIVERY' && (
              <label className="mt-3 block">
                <span className="mb-1.5 block text-[11px] font-medium text-white/55">
                  Delivery address *
                </span>
                <input
                  required
                  value={form.deliveryAddress}
                  onChange={update('deliveryAddress')}
                  className="input-glass h-10 w-full rounded-xl px-3 text-sm"
                  placeholder="Street, area, town"
                />
                <span className="mt-1 flex items-center gap-1 text-[11px] text-white/35">
                  <MapPin size={12} /> We confirm the delivery fee by phone before dispatch.
                </span>
              </label>
            )}

            <label className="mt-3 block">
              <span className="mb-1.5 block text-[11px] font-medium text-white/55">
                Notes for the team
              </span>
              <textarea
                value={form.notes}
                onChange={update('notes')}
                rows={3}
                className="input-glass w-full resize-none rounded-xl px-3 py-2.5 text-sm"
                placeholder="Preferred collection time, site access, anything else…"
              />
            </label>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200"
            >
              {error}
            </p>
          )}
        </div>

        {/* summary */}
        <aside className="h-fit rounded-2xl border border-white/10 bg-white/4 p-5">
          <h2 className="text-sm font-bold text-white">Order summary</h2>
          <div className="mt-3 space-y-2">
            {lines.map((line) => (
              <div key={line.productId} className="flex items-start justify-between gap-3 text-xs">
                <span className="min-w-0 flex-1 text-white/65">
                  {line.name}
                  <span className="text-white/30"> × {line.quantity}</span>
                </span>
                <span className="shrink-0 font-semibold text-white/80">
                  {formatPrice(line.price * line.quantity, line.currency)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
            <span className="text-xs font-semibold uppercase tracking-widest text-white/40">
              Total
            </span>
            <span className="text-lg font-bold text-white">{formatPrice(total, currency)}</span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-brand mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white disabled:opacity-60"
          >
            {submitting ? 'Placing order…' : 'Place order'}
          </button>

          <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-white/35">
            <Warning size={13} className="mt-0.5 shrink-0" />
            No payment is taken online. Pay on collection or on delivery.
          </p>
        </aside>
      </form>
    </div>
  );
}
