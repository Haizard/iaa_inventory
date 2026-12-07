import type { ReactNode } from 'react';
import { CheckCircle, Printer, Download, X, Phone, MapPin } from '@phosphor-icons/react';
import { formatCurrency } from '@/lib/utils';

/**
 * The shape the POS returns from GET /sales/:id.
 * Only the parts the receipt actually renders are typed.
 */
export interface ReceiptSale {
  id?: string;
  invoiceNo: string;
  createdAt: string | Date;
  status?: string;
  totalAmount: number | string;
  customer?: { name?: string | null; phone?: string | null; address?: string | null } | null;
  user?: { name?: string | null } | null;
  items?: {
    id?: string;
    quantity: number;
    unitPrice: number | string;
    subtotal?: number | string | null;
    product?: { name?: string; sku?: string; unit?: string | null } | null;
    productName?: string | null;
  }[];
  /** Optional, set by the POS when a payment method was chosen. */
  paymentMethod?: string | null;
  amountPaid?: number | string | null;
}

const PAYMENT_LABEL: Record<string, string> = {
  CASH: 'Cash',
  CARD: 'Card',
  MOBILE: 'Mobile money',
  MPESA: 'M-PESA',
  TIGO: 'Mixx by Yas',
  AIRTEL: 'Airtel Money',
  HALOPESA: 'HaloPesa',
  BANK: 'Bank transfer',
  CREDIT: 'On credit',
};

const money = (value: number | string | null | undefined) => formatCurrency(Number(value ?? 0));

const lineTotal = (item: NonNullable<ReceiptSale['items']>[number]) =>
  Number(item.subtotal ?? Number(item.unitPrice) * item.quantity);

const itemName = (item: NonNullable<ReceiptSale['items']>[number]) =>
  item.product?.name ?? item.productName ?? 'Item';

/** Total quantity across every line — the "N items" figure on the receipt. */
export const receiptItemCount = (sale: ReceiptSale) =>
  (sale.items ?? []).reduce((sum, item) => sum + item.quantity, 0);

// ─────────────────────────────────────────────────────────────────────────────
// PRINTABLE HTML — one source of truth for the print window
// ─────────────────────────────────────────────────────────────────────────────

/** Escapes values that go into the print window so a product name can't inject markup. */
const esc = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function buildReceiptHtml(sale: ReceiptSale): string {
  const items = (sale.items ?? [])
    .map((item) => {
      const name = esc(itemName(item));
      const unit = item.product?.unit ? ` <span class="unit">/${esc(item.product.unit)}</span>` : '';
      const sku = item.product?.sku ? `<div class="sku">${esc(item.product.sku)}</div>` : '';
      return `<tr>
        <td class="desc"><div class="name">${name}</div>${sku}</td>
        <td class="num">${item.quantity}</td>
        <td class="num">${esc(money(item.unitPrice))}${unit}</td>
        <td class="num strong">${esc(money(lineTotal(item)))}</td>
      </tr>`;
    })
    .join('');

  const count = receiptItemCount(sale);
  const paid = sale.amountPaid != null ? Number(sale.amountPaid) : null;
  const total = Number(sale.totalAmount ?? 0);
  const change = paid != null && paid > total ? paid - total : null;
  const payment = sale.paymentMethod
    ? PAYMENT_LABEL[sale.paymentMethod] ?? sale.paymentMethod
    : null;

  const when = new Date(sale.createdAt);
  const dateLine = when.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timeLine = when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<title>Receipt ${esc(sale.invoiceNo)}</title>
<style>
  @page { margin: 6mm; }
  * { box-sizing: border-box; }
  body {
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
    font-size: 11px; color: #111827; margin: 0; padding: 10px;
    max-width: 300px; -webkit-font-smoothing: antialiased;
  }
  .brand { text-align: center; padding-bottom: 10px; border-bottom: 2px solid #111827; }
  .brand h1 { margin: 0; font-size: 17px; letter-spacing: .14em; text-transform: uppercase; }
  .brand .tag { margin: 3px 0 0; font-size: 8.5px; letter-spacing: .18em; text-transform: uppercase; color: #6b7280; }
  .brand .contact { margin: 5px 0 0; font-size: 9px; color: #6b7280; }
  .meta { display: flex; justify-content: space-between; padding: 9px 0; border-bottom: 1px dashed #cbd5e1; }
  .meta div { line-height: 1.55; }
  .meta .label { font-size: 8px; letter-spacing: .12em; text-transform: uppercase; color: #9ca3af; }
  .meta .value { font-size: 10.5px; font-weight: 600; }
  .meta .right { text-align: right; }
  .invoice { font-family: 'SFMono-Regular', Menlo, Consolas, monospace; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  thead th {
    font-size: 8px; letter-spacing: .12em; text-transform: uppercase; color: #9ca3af;
    text-align: left; padding: 4px 2px; border-bottom: 1px solid #111827;
  }
  tbody td { padding: 6px 2px; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
  tbody tr:last-child td { border-bottom: 1px solid #111827; }
  .desc .name { font-weight: 600; line-height: 1.35; }
  .desc .sku { font-family: monospace; font-size: 8px; color: #9ca3af; margin-top: 1px; }
  .num { text-align: right; white-space: nowrap; }
  .strong { font-weight: 700; }
  .unit { color: #9ca3af; font-weight: 400; font-size: 9px; }
  th.num { text-align: right; }
  .totals { margin-top: 10px; }
  .totals .row { display: flex; justify-content: space-between; padding: 2.5px 0; font-size: 10.5px; }
  .totals .row span:first-child { color: #6b7280; }
  .grand {
    display: flex; justify-content: space-between; align-items: baseline;
    margin-top: 6px; padding: 9px 10px; border-radius: 6px;
    background: #111827; color: #fff;
  }
  .grand .k { font-size: 9px; letter-spacing: .16em; text-transform: uppercase; }
  .grand .v { font-size: 16px; font-weight: 800; letter-spacing: -.02em; }
  .paid { margin-top: 6px; }
  .paid .row { display: flex; justify-content: space-between; padding: 2.5px 0; font-size: 10.5px; }
  .paid .row span:first-child { color: #6b7280; }
  .paid .change { color: #047857; font-weight: 700; }
  .stamp {
    margin-top: 12px; text-align: center; padding: 6px; border-radius: 6px;
    background: #ecfdf5; color: #047857; font-size: 9px; font-weight: 700;
    letter-spacing: .14em; text-transform: uppercase;
  }
  .thanks { margin-top: 14px; text-align: center; }
  .thanks p { margin: 2px 0; }
  .thanks .big { font-size: 11px; font-weight: 700; }
  .thanks .small { font-size: 9px; color: #6b7280; }
  .barcode {
    margin-top: 12px; padding-top: 9px; border-top: 1px dashed #cbd5e1;
    text-align: center; font-family: monospace; font-size: 9px; letter-spacing: .28em; color: #6b7280;
  }
  @media print { body { padding: 0; } }
</style></head><body>
  <div class="brand">
    <h1>Midrock Hardware</h1>
    <p class="tag">Supply &amp; Distribution</p>
    <p class="contact">Arusha, Tanzania &middot; +255 712 000 000</p>
  </div>

  <div class="meta">
    <div>
      <div class="label">Receipt no.</div>
      <div class="value invoice">${esc(sale.invoiceNo)}</div>
      <div class="label" style="margin-top:5px">Date</div>
      <div class="value">${esc(dateLine)} &middot; ${esc(timeLine)}</div>
    </div>
    <div class="right">
      <div class="label">Customer</div>
      <div class="value">${esc(sale.customer?.name ?? 'Walk-in customer')}</div>
      <div class="label" style="margin-top:5px">Served by</div>
      <div class="value">${esc(sale.user?.name ?? '—')}</div>
    </div>
  </div>

  <table>
    <thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit</th><th class="num">Amount</th></tr></thead>
    <tbody>${items || '<tr><td colspan="4" style="text-align:center;color:#9ca3af">No items</td></tr>'}</tbody>
  </table>

  <div class="totals">
    <div class="row"><span>${count} item${count === 1 ? '' : 's'}</span><span class="strong">${esc(money(total))}</span></div>
  </div>
  <div class="grand"><span class="k">Total paid</span><span class="v">${esc(money(total))}</span></div>

  ${
    paid != null
      ? `<div class="paid">
          <div class="row"><span>Tendered${payment ? ` &middot; ${esc(payment)}` : ''}</span><span>${esc(money(paid))}</span></div>
          ${change != null ? `<div class="row"><span>Change</span><span class="change">${esc(money(change))}</span></div>` : ''}
        </div>`
      : payment
        ? `<div class="paid"><div class="row"><span>Payment</span><span>${esc(payment)}</span></div></div>`
        : ''
  }

  <div class="stamp">Paid in full</div>

  <div class="thanks">
    <p class="big">Thank you for your business</p>
    <p class="small">Goods sold are not returnable after 7 days.</p>
    <p class="small">Keep this receipt for warranty and exchanges.</p>
  </div>

  <div class="barcode">${esc(sale.invoiceNo)}</div>
</body></html>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// IN-APP MODAL
// ─────────────────────────────────────────────────────────────────────────────

interface SaleReceiptProps {
  sale: ReceiptSale;
  onClose: () => void;
  onPrint: () => void;
  onDownload: () => void;
}

export default function SaleReceipt({ sale, onClose, onPrint, onDownload }: SaleReceiptProps) {
  const items = sale.items ?? [];
  const count = receiptItemCount(sale);
  const paid = sale.amountPaid != null ? Number(sale.amountPaid) : null;
  const total = Number(sale.totalAmount ?? 0);
  const change = paid != null && paid > total ? paid - total : null;
  const payment = sale.paymentMethod
    ? PAYMENT_LABEL[sale.paymentMethod] ?? sale.paymentMethod
    : null;
  const when = new Date(sale.createdAt);

  const Meta = ({ label, value }: { label: string; value: ReactNode }) => (
    <div>
      <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/30">{label}</p>
      <p className="mt-0.5 text-xs font-semibold text-white/90">{value}</p>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-white/10 bg-[#0b1120] shadow-2xl text-white">
        {/* Brand header */}
        <div className="relative px-6 pt-6 pb-5 text-center">
          <button
            onClick={onClose}
            aria-label="Close receipt"
            className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-xl text-white/40 transition-all hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 ring-1 ring-emerald-400/30">
            <CheckCircle className="h-6 w-6 text-emerald-400" weight="fill" />
          </div>
          <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.24em] text-white/35">
            Payment received
          </p>
          <h2 className="mt-1 text-lg font-extrabold tracking-tight">Midrock Hardware</h2>
          <p className="text-[10px] text-white/40">Supply &amp; Distribution · Arusha</p>
        </div>

        {/* Invoice + meta */}
        <div className="mx-4 rounded-2xl border border-white/8 bg-white/4 px-4 py-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/30">Receipt no.</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-emerald-300">{sale.invoiceNo}</p>
            </div>
            <div className="text-right">
              <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/30">Date</p>
              <p className="mt-0.5 text-xs font-semibold text-white/90">
                {when.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
              </p>
              <p className="text-[10px] text-white/40">
                {when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/8 pt-3">
            <Meta label="Customer" value={sale.customer?.name ?? 'Walk-in customer'} />
            <Meta label="Served by" value={sale.user?.name ?? '—'} />
          </div>
        </div>

        {/* Line items */}
        <div className="mx-4 mt-3 max-h-56 overflow-y-auto rounded-2xl border border-white/8">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-white/4">
                <th className="px-3 py-2 text-left text-[9px] font-bold uppercase tracking-[0.14em] text-white/35">Item</th>
                <th className="px-2 py-2 text-center text-[9px] font-bold uppercase tracking-[0.14em] text-white/35">Qty</th>
                <th className="px-3 py-2 text-right text-[9px] font-bold uppercase tracking-[0.14em] text-white/35">Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-3 py-6 text-center text-xs text-white/30">
                    No line items on this sale
                  </td>
                </tr>
              )}
              {items.map((item, index) => (
                <tr key={item.id ?? index} className="border-t border-white/6">
                  <td className="px-3 py-2.5">
                    <p className="text-[13px] font-semibold leading-snug text-white/90">{itemName(item)}</p>
                    <p className="mt-0.5 text-[10px] text-white/35">
                      {money(item.unitPrice)}
                      {item.product?.unit ? ` / ${item.product.unit}` : ''}
                      {item.product?.sku ? ` · ${item.product.sku}` : ''}
                    </p>
                  </td>
                  <td className="px-2 py-2.5 text-center text-xs text-white/60">{item.quantity}</td>
                  <td className="px-3 py-2.5 text-right text-xs font-bold text-white">
                    {money(lineTotal(item))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="mx-4 mt-3 rounded-2xl border border-white/8 bg-white/4 px-4 py-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-white/50">
            <span>{count} item{count === 1 ? '' : 's'}</span>
            <span className="font-semibold text-white/70">{money(total)}</span>
          </div>
          {paid != null && (
            <div className="flex items-center justify-between text-xs text-white/50">
              <span>Tendered{payment ? ` · ${payment}` : ''}</span>
              <span className="font-semibold text-white/70">{money(paid)}</span>
            </div>
          )}
          {change != null && (
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/50">Change</span>
              <span className="font-bold text-emerald-300">{money(change)}</span>
            </div>
          )}
          {paid == null && payment && (
            <div className="flex items-center justify-between text-xs text-white/50">
              <span>Payment</span>
              <span className="font-semibold text-white/70">{payment}</span>
            </div>
          )}
          <div className="flex items-center justify-between rounded-xl bg-emerald-500/12 px-3 py-2.5 ring-1 ring-emerald-400/20">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-200/70">
              Total paid
            </span>
            <span className="text-base font-extrabold text-emerald-300">{money(total)}</span>
          </div>
        </div>

        {/* Thank you */}
        <div className="px-6 py-4 text-center">
          <p className="text-xs font-semibold text-white/80">Thank you for your business</p>
          <p className="mt-1 text-[10px] leading-relaxed text-white/35">
            Goods sold are not returnable after 7 days. Keep this receipt for warranty and exchanges.
          </p>
          <div className="mt-3 flex items-center justify-center gap-3 text-[10px] text-white/30">
            <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" /> +255 712 000 000</span>
            <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> Arusha</span>
          </div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2 border-t border-white/8 bg-black/20 px-4 py-3">
          <button
            onClick={onPrint}
            className="flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 text-sm font-semibold text-white/75 transition-all hover:bg-white/10 hover:text-white"
          >
            <Printer className="h-4 w-4" /> Print
          </button>
          <button
            onClick={onDownload}
            className="btn-glow flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white transition-all"
          >
            <Download className="h-4 w-4" /> PDF
          </button>
        </div>
      </div>
    </div>
  );
}
