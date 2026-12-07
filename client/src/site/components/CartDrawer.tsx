import { useNavigate } from 'react-router-dom';
import { X, Plus, Minus, Trash, ShoppingBag, ArrowRight } from '@phosphor-icons/react';
import { cartTotal, useCartStore } from '@/site/lib/cart';
import { formatPrice } from '@/site/lib/store';

export default function CartDrawer() {
  const navigate = useNavigate();
  const { lines, open, setOpen, setQuantity, remove } = useCartStore();

  if (!open) return null;

  const total = cartTotal(lines);
  const currency = lines[0]?.currency ?? 'TZS';

  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      <button
        aria-label="Close cart"
        onClick={() => setOpen(false)}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />

      <aside className="relative flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#070c18] shadow-2xl">
        <header className="flex items-center gap-3 border-b border-white/8 px-5 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/15 text-brand-light">
            <ShoppingBag size={18} weight="bold" />
          </span>
          <div className="mr-auto">
            <h2 className="text-sm font-bold text-white">Your cart</h2>
            <p className="text-[11px] text-white/40">
              {lines.length} product{lines.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-white/8 hover:text-white"
          >
            <X size={17} weight="bold" />
          </button>
        </header>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <ShoppingBag size={44} weight="bold" className="text-white/15" />
            <p className="text-sm text-white/50">Your cart is empty.</p>
            <button
              onClick={() => {
                setOpen(false);
                navigate('/products');
              }}
              className="btn-brand rounded-xl px-4 py-2 text-sm font-semibold text-white"
            >
              Browse products
            </button>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {lines.map((line) => (
                <div
                  key={line.productId}
                  className="rounded-xl border border-white/8 bg-white/4 p-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white/90">{line.name}</p>
                      <p className="text-[11px] text-white/35">{line.sku}</p>
                      <p className="mt-1 text-xs text-white/55">
                        {formatPrice(line.price, line.currency)} / {line.unit}
                      </p>
                    </div>
                    <button
                      onClick={() => remove(line.productId)}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/25 transition-colors hover:bg-rose-500/10 hover:text-rose-300"
                      aria-label={`Remove ${line.name}`}
                    >
                      <Trash size={14} weight="bold" />
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/25">
                      <button
                        onClick={() => setQuantity(line.productId, line.quantity - 1)}
                        className="flex h-8 w-8 items-center justify-center text-white/50 transition-colors hover:text-white"
                        aria-label="Decrease quantity"
                      >
                        <Minus size={13} weight="bold" />
                      </button>
                      <span className="min-w-8 text-center text-sm font-semibold text-white">
                        {line.quantity}
                      </span>
                      <button
                        onClick={() => setQuantity(line.productId, line.quantity + 1)}
                        disabled={line.quantity >= line.maxQuantity}
                        className="flex h-8 w-8 items-center justify-center text-white/50 transition-colors hover:text-white disabled:opacity-30"
                        aria-label="Increase quantity"
                      >
                        <Plus size={13} weight="bold" />
                      </button>
                    </div>
                    <p className="text-sm font-bold text-white">
                      {formatPrice(line.price * line.quantity, line.currency)}
                    </p>
                  </div>

                  {line.quantity >= line.maxQuantity && (
                    <p className="mt-2 text-[11px] text-amber-300/80">
                      Only {line.maxQuantity} {line.unit} available online
                    </p>
                  )}
                </div>
              ))}
            </div>

            <footer className="border-t border-white/8 px-5 py-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-widest text-white/40">
                  Subtotal
                </span>
                <span className="text-lg font-bold text-white">{formatPrice(total, currency)}</span>
              </div>
              <button
                onClick={() => {
                  setOpen(false);
                  navigate('/checkout');
                }}
                className="btn-brand flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white"
              >
                Checkout <ArrowRight size={16} weight="bold" />
              </button>
              <p className="mt-2 text-center text-[11px] text-white/35">
                Pay on collection or on delivery — no online payment needed.
              </p>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
