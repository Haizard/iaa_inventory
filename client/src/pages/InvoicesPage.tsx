import { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Trash,
  PencilSimple,
  Download,
  Printer,
  Receipt,
  FileText,
  CheckCircle,
  XCircle,
  Copy,
  ArrowRight,
  Eye,
  Warning,
  WhatsappLogo,
} from '@phosphor-icons/react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import api from '@/lib/api';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import { usePermissions } from '@/hooks/use-permissions';
import RoleGuard from '@/components/RoleGuard';
import {
  generateInvoicePDF,
  printInvoicePDF,
  type InvoiceDocument,
} from '@/lib/pdf';

type InvoiceType = 'PROFORMA' | 'INVOICE';
type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PAID' | 'CANCELLED' | 'CONVERTED';

interface InvoiceItemRecord {
  id?: string;
  productId?: string | null;
  name: string;
  description?: string | null;
  quantity: number | string;
  unit?: string | null;
  unitPrice: number | string;
  subtotal: number | string;
}

interface InvoiceRecord {
  id: string;
  number: string;
  type: InvoiceType;
  status: InvoiceStatus;
  customerId?: string | null;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  customerAddress?: string | null;
  issueDate: string;
  dueDate?: string | null;
  validUntil?: string | null;
  currency?: string | null;
  subtotal: number | string;
  discountAmount?: number | string | null;
  taxRate?: number | string | null;
  taxAmount?: number | string | null;
  totalAmount: number | string;
  amountPaid?: number | string | null;
  paymentMethod?: string | null;
  paidAt?: string | null;
  notes?: string | null;
  terms?: string | null;
  createdAt: string;
  updatedAt?: string;
  createdBy?: { id: string; name: string } | null;
  convertedFrom?: { id: string; number: string } | null;
  convertedTo?: { id: string; number: string; status: InvoiceStatus } | null;
  items?: InvoiceItemRecord[];
  _count?: { items: number };
}

interface InvoiceStats {
  openProformas: number;
  issuedInvoices: number;
  draftDocuments: number;
  outstandingAmount: number;
  paidThisMonth: number;
}

interface CustomerOption {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
}

interface ProductOption {
  id: string;
  name: string;
  sku: string;
  price: number | string;
  unit: string;
  shortDescription?: string | null;
}

interface DraftLine {
  key: string;
  productId: string;
  name: string;
  quantity: string;
  unit: string;
  unitPrice: string;
}

const todayInput = () => new Date().toLocaleDateString('en-CA');
const dateInput = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-CA') : '';
const futureInput = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString('en-CA');
};
const newLine = (): DraftLine => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  productId: '',
  name: '',
  quantity: '1',
  unit: 'pcs',
  unitPrice: '',
});

const statusBadge = (status: InvoiceStatus) => {
  if (status === 'PAID') return 'badge-success';
  if (status === 'CANCELLED') return 'badge-danger';
  if (status === 'ISSUED') return 'badge-info';
  if (status === 'CONVERTED') return 'badge-warning';
  return 'badge-neutral';
};

const typeBadge = (type: InvoiceType) =>
  type === 'PROFORMA' ? 'badge-warning' : 'badge-info';

const typeLabel = (type: InvoiceType) => (type === 'PROFORMA' ? 'Proforma' : 'Invoice');

function toPdfDocument(invoice: InvoiceRecord): InvoiceDocument {
  return {
    ...invoice,
    items: (invoice.items ?? []).map((item) => ({
      name: item.name,
      description: item.description,
      quantity: item.quantity,
      unit: item.unit,
      unitPrice: item.unitPrice,
      subtotal: item.subtotal,
    })),
  };
}

/* ─────────────────────────────────────────────────────────────────────────── */
/* Builder                                                                     */
/* ─────────────────────────────────────────────────────────────────────────── */

function InvoiceBuilder({
  initial,
  type,
  currency,
  defaultCustomerId,
  onClose,
  onSaved,
}: {
  initial?: InvoiceRecord;
  type: InvoiceType;
  currency?: string;
  defaultCustomerId?: string;
  onClose: () => void;
  onSaved: (invoice: InvoiceRecord) => void;
}) {
  const qc = useQueryClient();
  const documentType = initial?.type ?? type;
  const isProforma = documentType === 'PROFORMA';
  const [customerId, setCustomerId] = useState(
    initial?.customerId ?? defaultCustomerId ?? ''
  );
  const [issueDate, setIssueDate] = useState(
    initial ? dateInput(initial.issueDate) : todayInput()
  );
  const [targetDate, setTargetDate] = useState(
    initial
      ? dateInput(isProforma ? initial.validUntil : initial.dueDate)
      : futureInput(isProforma ? 14 : 30)
  );
  const [lines, setLines] = useState<DraftLine[]>(() => {
    if (initial?.items?.length) {
      return initial.items.map((item, index) => ({
        key: `${index}-${item.id ?? item.name}`,
        productId: item.productId ?? '',
        name: item.name,
        quantity: String(Number(item.quantity)),
        unit: item.unit ?? 'pcs',
        unitPrice: String(Number(item.unitPrice)),
      }));
    }
    return [newLine()];
  });
  const [discountAmount, setDiscountAmount] = useState(
    initial ? String(Number(initial.discountAmount ?? 0)) : '0'
  );
  const [taxRate, setTaxRate] = useState(
    initial ? String(Number(initial.taxRate ?? 0)) : '0'
  );
  const [notes, setNotes] = useState(
    initial?.notes ??
      (isProforma
        ? ''
        : 'Thank you for your business. Please quote the invoice number on your payment.')
  );
  const [terms, setTerms] = useState(
    initial?.terms ??
      (isProforma
        ? 'This proforma is valid until the date shown. Prices are subject to stock availability.'
        : 'Payment due within 30 days. Goods remain the property of Midrock Hardware Ltd until paid in full.')
  );

  const customersQuery = useQuery({
    queryKey: ['customers'],
    queryFn: () => api.get('/customers').then((response) => response.data as CustomerOption[]),
  });
  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: () => api.get('/products').then((response) => response.data as ProductOption[]),
  });

  const customers = customersQuery.data ?? [];
  const products = productsQuery.data ?? [];

  const updateLine = (key: string, patch: Partial<DraftLine>) =>
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line))
    );

  const selectProduct = (key: string, value: string) => {
    if (value === 'CUSTOM') {
      updateLine(key, { productId: '', name: '', unit: 'pcs', unitPrice: '' });
      return;
    }
    const product = products.find((item) => item.id === value);
    if (!product) return;
    updateLine(key, {
      productId: product.id,
      name: product.name,
      unit: product.unit || 'pcs',
      unitPrice: String(Number(product.price)),
    });
  };

  const subtotal = lines.reduce(
    (sum, line) => sum + Number(line.quantity || 0) * Number(line.unitPrice || 0),
    0
  );
  const discount = Math.min(Math.max(Number(discountAmount || 0), 0), subtotal);
  const taxPercent = Math.min(Math.max(Number(taxRate || 0), 0), 100);
  const taxAmount = ((subtotal - discount) * taxPercent) / 100;
  const total = subtotal - discount + taxAmount;

  const saveMutation = useMutation({
    mutationFn: (status: 'DRAFT' | 'ISSUED') => {
      const payload = {
        type: documentType,
        status,
        customerId,
        issueDate,
        dueDate: isProforma ? null : targetDate,
        validUntil: isProforma ? targetDate : null,
        items: lines.map((line) => ({
          productId: line.productId || undefined,
          name: line.name,
          quantity: Number(line.quantity || 0),
          unit: line.unit || 'pcs',
          unitPrice: Number(line.unitPrice || 0),
        })),
        discountAmount: Number(discountAmount || 0),
        taxRate: Number(taxRate || 0),
        notes,
        terms,
      };
      return initial
        ? api.put(`/invoices/${initial.id}`, payload)
        : api.post('/invoices', payload);
    },
    onSuccess: (response) => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['invoice-stats'] });
      qc.invalidateQueries({ queryKey: ['invoice'] });
      toast({
        title: initial ? 'Document updated' : `${typeLabel(documentType)} created`,
      });
      onSaved(response.data as InvoiceRecord);
    },
    onError: (error: any) =>
      toast({
        title: error.response?.data?.message || 'Could not save the document',
        variant: 'destructive',
      }),
  });

  const submit = (status: 'DRAFT' | 'ISSUED') => {
    if (!customerId) {
      toast({ title: 'Choose a customer first', variant: 'destructive' });
      return;
    }
    const validLines = lines.filter(
      (line) => (line.productId || line.name.trim()) && Number(line.quantity) > 0
    );
    if (!validLines.length) {
      toast({
        title: 'Add at least one line with a description and quantity',
        variant: 'destructive',
      });
      return;
    }
    saveMutation.mutate(status);
  };

  const editingIssued = initial?.status === 'ISSUED';

  return (
    <div className="flex max-h-[90vh] flex-col">
      <div
        className="flex items-start justify-between gap-4 px-6 py-5"
        style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}
      >
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-white">
              {initial ? `Edit ${initial.number}` : `New ${typeLabel(documentType)}`}
            </h2>
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest',
                typeBadge(documentType)
              )}
            >
              {typeLabel(documentType)}
            </span>
          </div>
          <p className="mt-1 text-xs text-white/40">
            {isProforma
              ? 'A quotation the customer can accept before you convert it to an invoice.'
              : 'A demand for payment. Invoices can be marked paid once settled.'}
          </p>
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
        {/* Customer + dates */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-white/60">
              Customer *
            </label>
            <Select value={customerId} onValueChange={setCustomerId}>
              <SelectTrigger className="input-glass h-9 rounded-xl border-0 text-xs text-white/80">
                <SelectValue placeholder="Choose a customer" />
              </SelectTrigger>
              <SelectContent>
                {customers.map((customer) => (
                  <SelectItem key={customer.id} value={customer.id}>
                    {customer.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-white/60">
              Issue date
            </label>
            <input
              type="date"
              value={issueDate}
              onChange={(event) => setIssueDate(event.target.value)}
              className="input-glass h-9 w-full rounded-xl px-3 text-xs"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-white/60">
              {isProforma ? 'Valid until' : 'Due date'}
            </label>
            <input
              type="date"
              value={targetDate}
              onChange={(event) => setTargetDate(event.target.value)}
              className="input-glass h-9 w-full rounded-xl px-3 text-xs"
            />
          </div>
        </div>

        {/* Lines */}
        <div className="glass overflow-hidden rounded-2xl">
          <div
            className="flex items-center justify-between px-4 py-3"
            style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}
          >
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/45">
              Line items
            </p>
            <button
              type="button"
              onClick={() => setLines((current) => [...current, newLine()])}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white/60 hover:border-white/25 hover:text-white"
            >
              <Plus size={13} /> Add line
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-xs">
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                  <th className="px-4 py-2 text-left text-[9px] font-bold uppercase tracking-widest text-white/30">
                    Item
                  </th>
                  <th className="w-20 px-2 py-2 text-right text-[9px] font-bold uppercase tracking-widest text-white/30">
                    Qty
                  </th>
                  <th className="w-20 px-2 py-2 text-left text-[9px] font-bold uppercase tracking-widest text-white/30">
                    Unit
                  </th>
                  <th className="w-32 px-2 py-2 text-right text-[9px] font-bold uppercase tracking-widest text-white/30">
                    Unit price
                  </th>
                  <th className="w-28 px-2 py-2 text-right text-[9px] font-bold uppercase tracking-widest text-white/30">
                    Amount
                  </th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => {
                  const amount = Number(line.quantity || 0) * Number(line.unitPrice || 0);
                  return (
                    <tr
                      key={line.key}
                      style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}
                    >
                      <td className="px-4 py-2 align-top">
                        <Select
                          value={line.productId || 'CUSTOM'}
                          onValueChange={(value) => selectProduct(line.key, value)}
                        >
                          <SelectTrigger className="input-glass h-8 rounded-lg border-0 text-[11px] text-white/80">
                            <SelectValue placeholder="Choose a product" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="CUSTOM">Custom item</SelectItem>
                            {products.map((product) => (
                              <SelectItem key={product.id} value={product.id}>
                                {product.name}
                                <span className="ml-1 text-white/30">({product.sku})</span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {!line.productId && (
                          <input
                            value={line.name}
                            onChange={(event) =>
                              updateLine(line.key, { name: event.target.value })
                            }
                            placeholder="Item or service description"
                            className="input-glass mt-1 h-8 w-full rounded-lg px-2 text-[11px]"
                          />
                        )}
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.quantity}
                          onChange={(event) =>
                            updateLine(line.key, { quantity: event.target.value })
                          }
                          className="input-glass h-8 w-full rounded-lg px-2 text-right text-[11px]"
                        />
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input
                          value={line.unit}
                          onChange={(event) =>
                            updateLine(line.key, { unit: event.target.value })
                          }
                          className="input-glass h-8 w-full rounded-lg px-2 text-[11px]"
                        />
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.unitPrice}
                          onChange={(event) =>
                            updateLine(line.key, { unitPrice: event.target.value })
                          }
                          className="input-glass h-8 w-full rounded-lg px-2 text-right text-[11px]"
                        />
                      </td>
                      <td className="px-2 py-2 text-right align-top text-[11px] font-semibold text-white/75">
                        {formatCurrency(amount)}
                      </td>
                      <td className="px-2 py-2 align-top">
                        <button
                          type="button"
                          disabled={lines.length === 1}
                          onClick={() =>
                            setLines((current) =>
                              current.filter((item) => item.key !== line.key)
                            )
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-white/25 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-20"
                        >
                          <Trash size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Notes, terms, totals */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-white/60">
                Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                className="input-glass w-full resize-none rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-white/60">
                Payment terms
              </label>
              <textarea
                rows={2}
                value={terms}
                onChange={(event) => setTerms(event.target.value)}
                className="input-glass w-full resize-none rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="glass space-y-3 rounded-2xl p-4">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-white/45">Subtotal</span>
              <span className="font-semibold text-white/80">{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-white/45">Discount</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={discountAmount}
                onChange={(event) => setDiscountAmount(event.target.value)}
                className="input-glass h-7 w-28 rounded-lg px-2 text-right text-[11px]"
              />
            </div>
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-white/45">VAT %</span>
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={taxRate}
                onChange={(event) => setTaxRate(event.target.value)}
                className="input-glass h-7 w-28 rounded-lg px-2 text-right text-[11px]"
              />
            </div>
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-white/45">VAT amount</span>
              <span className="font-semibold text-white/80">{formatCurrency(taxAmount)}</span>
            </div>
            <div
              className="flex items-center justify-between gap-3 pt-3 text-sm"
              style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}
            >
              <span className="font-semibold text-white/70">Total</span>
              <span className="font-bold text-emerald-300">{formatCurrency(total)}</span>
            </div>
            {currency && currency !== 'TZS' && (
              <p className="text-right text-[10px] text-white/30">Currency: {currency}</p>
            )}
          </div>
        </div>
      </div>

      <div
        className="flex items-center justify-between gap-3 px-6 py-4"
        style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}
      >
        <p className="text-[11px] text-white/30">
          {initial ? 'Changes apply immediately.' : 'Numbers are assigned automatically.'}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm font-medium text-white/60 transition-all hover:bg-white/10 hover:text-white"
          >
            Cancel
          </button>
          {initial ? (
            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={() => submit(editingIssued ? 'ISSUED' : 'DRAFT')}
              className="btn-glow flex h-9 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white transition-all disabled:opacity-40"
            >
              Save changes
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => submit('DRAFT')}
                className="flex h-9 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm font-semibold text-white/70 transition-all hover:bg-white/10 hover:text-white disabled:opacity-40"
              >
                Save draft
              </button>
              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => submit('ISSUED')}
                className="btn-glow flex h-9 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white transition-all disabled:opacity-40"
              >
                <CheckCircle size={15} /> Create &amp; issue
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/* Page                                                                        */
/* ─────────────────────────────────────────────────────────────────────────── */

export default function InvoicesPage() {
  const qc = useQueryClient();
  const {
    canViewInvoices,
    canCreateInvoice,
    canEditInvoice,
    canDeleteInvoice,
  } = usePermissions();

  const [typeFilter, setTypeFilter] = useState<'ALL' | InvoiceType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | InvoiceStatus>('ALL');
  const [search, setSearch] = useState('');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [builder, setBuilder] = useState<
    | { mode: 'new'; type: InvoiceType; customerId?: string }
    | { mode: 'edit'; invoice: InvoiceRecord }
    | null
  >(null);
  const [searchParams, setSearchParams] = useSearchParams();

  // Dashboard / customer shortcuts link here with ?new=PROFORMA or
  // ?new=INVOICE (optionally &customer=<id>).
  useEffect(() => {
    const requested = searchParams.get('new');
    if (requested === 'PROFORMA' || requested === 'INVOICE') {
      setBuilder({
        mode: 'new',
        type: requested,
        customerId: searchParams.get('customer') ?? undefined,
      });
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      next.delete('customer');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const listQuery = useQuery({
    queryKey: ['invoices', typeFilter, statusFilter, search],
    queryFn: () =>
      api
        .get('/invoices', {
          params: {
            type: typeFilter === 'ALL' ? undefined : typeFilter,
            status: statusFilter === 'ALL' ? undefined : statusFilter,
            search: search || undefined,
          },
        })
        .then((response) => response.data as InvoiceRecord[]),
  });

  const statsQuery = useQuery({
    queryKey: ['invoice-stats'],
    queryFn: () => api.get('/invoices/stats').then((response) => response.data as InvoiceStats),
  });

  const detailQuery = useQuery({
    queryKey: ['invoice', detailId],
    queryFn: () => api.get(`/invoices/${detailId}`).then((response) => response.data as InvoiceRecord),
    enabled: Boolean(detailId),
  });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['invoices'] });
    qc.invalidateQueries({ queryKey: ['invoice-stats'] });
    qc.invalidateQueries({ queryKey: ['invoice'] });
  };

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ISSUED' | 'PAID' | 'CANCELLED' }) =>
      api.patch(`/invoices/${id}/status`, { status }),
    onSuccess: (_data, variables) => {
      invalidateAll();
      toast({
        title:
          variables.status === 'PAID'
            ? 'Invoice marked as paid'
            : variables.status === 'CANCELLED'
              ? 'Document cancelled'
              : 'Document issued',
      });
    },
    onError: (error: any) =>
      toast({
        title: error.response?.data?.message || 'Could not update the document',
        variant: 'destructive',
      }),
  });

  const reminderMutation = useMutation({
    mutationFn: (id: string) => api.post(`/reminders/invoices/${id}/whatsapp`),
    onSuccess: (response) => {
      const url = response.data?.url;
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
      toast({
        title: 'Payment reminder prepared',
        description: 'WhatsApp opened with a prefilled message and the reminder was saved.',
      });
    },
    onError: (error: any) =>
      toast({
        title: error.response?.data?.message || 'Could not prepare the reminder',
        variant: 'destructive',
      }),
  });

  const convertMutation = useMutation({
    mutationFn: (id: string) => api.post(`/invoices/${id}/convert`),
    onSuccess: (response) => {
      invalidateAll();
      const invoice = response.data as InvoiceRecord;
      setDetailId(invoice.id);
      toast({ title: `Invoice ${invoice.number} created from the proforma` });
    },
    onError: (error: any) =>
      toast({
        title: error.response?.data?.message || 'Could not convert the proforma',
        variant: 'destructive',
      }),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => api.post(`/invoices/${id}/duplicate`),
    onSuccess: (response) => {
      invalidateAll();
      const copy = response.data as InvoiceRecord;
      setBuilder({ mode: 'edit', invoice: copy });
      toast({ title: `Draft ${copy.number} created` });
    },
    onError: (error: any) =>
      toast({
        title: error.response?.data?.message || 'Could not duplicate the document',
        variant: 'destructive',
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/invoices/${id}`),
    onSuccess: () => {
      invalidateAll();
      setDetailId(null);
      toast({ title: 'Document deleted' });
    },
    onError: (error: any) =>
      toast({
        title: error.response?.data?.message || 'Could not delete the document',
        variant: 'destructive',
      }),
  });

  const invoices = listQuery.data ?? [];
  const stats = statsQuery.data;
  const detail = detailQuery.data;

  const openEdit = async (id: string) => {
    try {
      const response = await api.get(`/invoices/${id}`);
      setBuilder({ mode: 'edit', invoice: response.data as InvoiceRecord });
      setDetailId(null);
    } catch (error: any) {
      toast({
        title: error.response?.data?.message || 'Could not open the document',
        variant: 'destructive',
      });
    }
  };

  const handlePdf = async (invoice: InvoiceRecord, print = false) => {
    try {
      const full =
        invoice.items?.length || !invoice._count
          ? invoice
          : ((await api.get(`/invoices/${invoice.id}`)).data as InvoiceRecord);
      if (print) await printInvoicePDF(toPdfDocument(full));
      else await generateInvoicePDF(toPdfDocument(full));
    } catch {
      toast({ title: 'Could not generate the PDF', variant: 'destructive' });
    }
  };

  const filterTabs: { key: 'ALL' | InvoiceType; label: string }[] = [
    { key: 'ALL', label: 'All' },
    { key: 'PROFORMA', label: 'Proformas' },
    { key: 'INVOICE', label: 'Invoices' },
  ];

  const statCards = useMemo(
    () => [
      {
        label: 'Open Proformas',
        value: stats?.openProformas ?? 0,
        sub: 'Draft or issued',
        icon: FileText,
        tone: 'glass-amber text-amber-300',
        iconBg: 'bg-amber-500/20',
      },
      {
        label: 'Issued Invoices',
        value: stats?.issuedInvoices ?? 0,
        sub: 'Awaiting payment',
        icon: Receipt,
        tone: 'glass-blue text-blue-300',
        iconBg: 'bg-blue-500/20',
      },
      {
        label: 'Outstanding',
        value: formatCurrency(stats?.outstandingAmount ?? 0),
        sub: 'Issued invoices',
        icon: Warning,
        tone: 'glass-rose text-rose-300',
        iconBg: 'bg-rose-500/20',
      },
      {
        label: 'Paid This Month',
        value: formatCurrency(stats?.paidThisMonth ?? 0),
        sub: 'Settled invoices',
        icon: CheckCircle,
        tone: 'glass-emerald text-emerald-300',
        iconBg: 'bg-emerald-500/20',
      },
    ],
    [stats]
  );

  return (
    <RoleGuard allowed={canViewInvoices} message="Your role does not include invoicing.">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-white">Invoices &amp; Proformas</h1>
            <p className="mt-0.5 text-xs text-white/50">
              Quote a customer with a proforma, then convert it into an invoice.
            </p>
          </div>
          {canCreateInvoice && (
            <div className="flex gap-2">
              <button
                onClick={() => setBuilder({ mode: 'new', type: 'PROFORMA' })}
                className="flex h-9 items-center gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 text-sm font-semibold text-amber-200 transition-all hover:bg-amber-500/15"
              >
                <FileText size={16} /> New Proforma
              </button>
              <button
                onClick={() => setBuilder({ mode: 'new', type: 'INVOICE' })}
                className="btn-glow flex h-9 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white transition-all"
              >
                <Plus size={16} weight="bold" /> New Invoice
              </button>
            </div>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {statCards.map((card) => (
            <div key={card.label} className={cn('glass rounded-2xl p-4', card.tone)}>
              <div className="mb-3 flex items-start justify-between">
                <div className={cn('flex h-10 w-10 items-center justify-center rounded-xl', card.iconBg)}>
                  <card.icon size={19} weight="bold" className={card.tone.split(' ')[1]} />
                </div>
              </div>
              <p className="truncate text-lg font-bold leading-none text-white">{card.value}</p>
              <p className="mt-2 text-[10px] font-semibold uppercase tracking-widest text-white/40">
                {card.label}
              </p>
              <p className="mt-0.5 text-[10px] text-white/25">{card.sub}</p>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="glass flex flex-wrap items-center gap-2 rounded-2xl p-3">
          <div className="flex gap-1">
            {filterTabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setTypeFilter(tab.key)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-all',
                  typeFilter === tab.key
                    ? 'bg-blue-500/20 text-blue-200'
                    : 'text-white/40 hover:text-white/70'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as 'ALL' | InvoiceStatus)}
            >
              <SelectTrigger className="input-glass h-8 w-36 rounded-lg border-0 text-[11px] text-white/70">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                <SelectItem value="DRAFT">Draft</SelectItem>
                <SelectItem value="ISSUED">Issued</SelectItem>
                <SelectItem value="PAID">Paid</SelectItem>
                <SelectItem value="CANCELLED">Cancelled</SelectItem>
                <SelectItem value="CONVERTED">Converted</SelectItem>
              </SelectContent>
            </Select>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search number or customer…"
              className="input-glass h-8 w-56 rounded-lg px-3 text-[11px]"
            />
          </div>
        </div>

        {/* Table */}
        <div className="glass overflow-hidden rounded-2xl">
          <div className="px-6 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
            <h2 className="text-sm font-semibold text-white/80">
              Documents ({invoices.length})
            </h2>
          </div>

          {listQuery.isLoading ? (
            <div className="flex justify-center py-16">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500/30 border-t-blue-400" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow
                  className="border-b"
                  style={{
                    borderColor: 'rgba(255,255,255,0.08)',
                    background: 'rgba(255,255,255,0.04)',
                  }}
                >
                  {['Number', 'Customer', 'Type', 'Issued', 'Due / Valid', 'Total', 'Status', ''].map(
                    (heading) => (
                      <TableHead
                        key={heading || 'actions'}
                        className={cn(
                          'px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-white/30',
                          ['Total', ''].includes(heading) ? 'text-right' : 'text-left'
                        )}
                      >
                        {heading}
                      </TableHead>
                    )
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8}>
                      <div className="flex flex-col items-center justify-center py-16 text-white/25">
                        <Receipt size={48} weight="bold" className="mb-3 opacity-40" />
                        <p className="text-sm">No documents yet</p>
                        {canCreateInvoice && (
                          <p className="mt-1 text-xs">
                            Create a proforma or invoice to get started.
                          </p>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  invoices.map((invoice) => (
                    <TableRow
                      key={invoice.id}
                      className="glass-row cursor-pointer border-b transition-colors"
                      style={{ borderColor: 'rgba(255,255,255,0.05)' }}
                      onClick={() => setDetailId(invoice.id)}
                    >
                      <TableCell className="px-6 py-3 text-sm">
                        <span className="font-semibold text-white/90">{invoice.number}</span>
                        {invoice.convertedTo && (
                          <p className="text-[10px] text-violet-300/70">
                            → {invoice.convertedTo.number}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="px-6 py-3 text-sm text-white/70">
                        <p className="max-w-[180px] truncate">{invoice.customerName}</p>
                        {invoice.customerPhone && (
                          <p className="text-[10px] text-white/30">{invoice.customerPhone}</p>
                        )}
                      </TableCell>
                      <TableCell className="px-6 py-3">
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-1 text-[10px] font-bold',
                            typeBadge(invoice.type)
                          )}
                        >
                          {typeLabel(invoice.type)}
                        </span>
                      </TableCell>
                      <TableCell className="px-6 py-3 text-xs text-white/55">
                        {formatDate(invoice.issueDate)}
                      </TableCell>
                      <TableCell className="px-6 py-3 text-xs text-white/55">
                        {invoice.type === 'PROFORMA'
                          ? invoice.validUntil
                            ? formatDate(invoice.validUntil)
                            : '—'
                          : invoice.dueDate
                            ? formatDate(invoice.dueDate)
                            : '—'}
                      </TableCell>
                      <TableCell className="px-6 py-3 text-right text-sm font-semibold text-emerald-300">
                        {formatCurrency(invoice.totalAmount)}
                      </TableCell>
                      <TableCell className="px-6 py-3">
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-1 text-[10px] font-bold',
                            statusBadge(invoice.status)
                          )}
                        >
                          {invoice.status}
                        </span>
                      </TableCell>
                      <TableCell className="px-6 py-3">
                        <div
                          className="flex justify-end gap-1.5"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <button
                            onClick={() => setDetailId(invoice.id)}
                            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/8 text-white/30 transition-all hover:bg-blue-500/10 hover:text-blue-400"
                            title="View"
                          >
                            <Eye size={14} />
                          </button>
                          <button
                            onClick={() => handlePdf(invoice)}
                            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/8 text-white/30 transition-all hover:bg-emerald-500/10 hover:text-emerald-400"
                            title="Download PDF"
                          >
                            <Download size={14} />
                          </button>
                          {invoice.status === 'ISSUED' && invoice.customerPhone && (
                            <button
                              onClick={() => reminderMutation.mutate(invoice.id)}
                              disabled={reminderMutation.isPending}
                              className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-500/15 text-white/30 transition-all hover:bg-emerald-500/10 hover:text-emerald-400 disabled:opacity-50"
                              title="Send WhatsApp payment reminder"
                            >
                              <WhatsappLogo size={14} />
                            </button>
                          )}
                          {canEditInvoice &&
                            (invoice.status === 'DRAFT' || invoice.status === 'ISSUED') && (
                              <button
                                onClick={() => openEdit(invoice.id)}
                                className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/8 text-white/30 transition-all hover:bg-white/10 hover:text-white"
                                title="Edit"
                              >
                                <PencilSimple size={14} />
                              </button>
                            )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      {/* Builder */}
      <Dialog open={builder !== null} onOpenChange={(open) => !open && setBuilder(null)}>
        <DialogContent className="glass-heavy mx-4 max-w-5xl overflow-hidden rounded-2xl border-white/10 p-0 text-white shadow-2xl">
          {builder && (
            <InvoiceBuilder
              key={
                builder.mode === 'edit'
                  ? builder.invoice.id
                  : `${builder.type}-${builder.customerId ?? ''}`
              }
              initial={builder.mode === 'edit' ? builder.invoice : undefined}
              type={builder.mode === 'new' ? builder.type : builder.invoice.type}
              defaultCustomerId={
                builder.mode === 'new' ? builder.customerId : undefined
              }
              onClose={() => setBuilder(null)}
              onSaved={(saved) => {
                setBuilder(null);
                setDetailId(saved.id);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Detail */}
      <Dialog
        open={detailId !== null}
        onOpenChange={(open) => {
          if (!open) setDetailId(null);
        }}
      >
        <DialogContent className="glass-heavy mx-4 max-h-[90vh] max-w-3xl overflow-y-auto rounded-2xl border-white/10 p-0 text-white shadow-2xl">
          {detailQuery.isLoading || !detail ? (
            <div className="flex justify-center py-20">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500/30 border-t-blue-400" />
            </div>
          ) : (
            <div>
              <div
                className="flex flex-wrap items-start justify-between gap-3 px-6 py-5"
                style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-white">{detail.number}</h2>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest',
                        typeBadge(detail.type)
                      )}
                    >
                      {typeLabel(detail.type)}
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest',
                        statusBadge(detail.status)
                      )}
                    >
                      {detail.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-white/40">
                    Issued {formatDate(detail.issueDate)}
                    {detail.type === 'PROFORMA'
                      ? detail.validUntil
                        ? ` · valid until ${formatDate(detail.validUntil)}`
                        : ''
                      : detail.dueDate
                        ? ` · due ${formatDate(detail.dueDate)}`
                        : ''}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-widest text-white/30">Total</p>
                  <p className="text-lg font-bold text-emerald-300">
                    {formatCurrency(detail.totalAmount)}
                  </p>
                </div>
              </div>

              <div className="space-y-4 px-6 py-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="glass rounded-xl p-3">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-white/30">
                      Bill to
                    </p>
                    <p className="mt-1 text-sm font-semibold text-white/85">
                      {detail.customerName}
                    </p>
                    {detail.customerAddress && (
                      <p className="text-[11px] text-white/45">{detail.customerAddress}</p>
                    )}
                    {detail.customerPhone && (
                      <p className="text-[11px] text-white/45">{detail.customerPhone}</p>
                    )}
                    {detail.customerEmail && (
                      <p className="text-[11px] text-white/45">{detail.customerEmail}</p>
                    )}
                  </div>
                  <div className="glass rounded-xl p-3 text-[11px] text-white/50">
                    <p>
                      <span className="text-white/30">Prepared by:</span>{' '}
                      {detail.createdBy?.name ?? '—'}
                    </p>
                    {detail.convertedFrom && (
                      <p className="mt-1">
                        <span className="text-white/30">From proforma:</span>{' '}
                        {detail.convertedFrom.number}
                      </p>
                    )}
                    {detail.convertedTo && (
                      <p className="mt-1">
                        <span className="text-white/30">Converted to:</span>{' '}
                        {detail.convertedTo.number}
                      </p>
                    )}
                    {detail.status === 'PAID' && (
                      <p className="mt-1">
                        <span className="text-white/30">Paid:</span>{' '}
                        {formatCurrency(detail.amountPaid ?? detail.totalAmount)}
                        {detail.paidAt ? ` · ${formatDate(detail.paidAt)}` : ''}
                      </p>
                    )}
                  </div>
                </div>

                <div className="glass overflow-hidden rounded-xl">
                  <table className="w-full text-xs">
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                        <th className="px-3 py-2 text-left text-[9px] font-bold uppercase tracking-widest text-white/30">
                          Item
                        </th>
                        <th className="px-3 py-2 text-right text-[9px] font-bold uppercase tracking-widest text-white/30">
                          Qty
                        </th>
                        <th className="px-3 py-2 text-right text-[9px] font-bold uppercase tracking-widest text-white/30">
                          Unit price
                        </th>
                        <th className="px-3 py-2 text-right text-[9px] font-bold uppercase tracking-widest text-white/30">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {(detail.items ?? []).map((item, index) => (
                        <tr
                          key={item.id ?? index}
                          style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}
                        >
                          <td className="px-3 py-2 text-white/75">{item.name}</td>
                          <td className="px-3 py-2 text-right text-white/55">
                            {Number(item.quantity)} {item.unit ?? ''}
                          </td>
                          <td className="px-3 py-2 text-right text-white/55">
                            {formatCurrency(item.unitPrice)}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-white/80">
                            {formatCurrency(item.subtotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="ml-auto w-full max-w-xs space-y-1.5 text-xs">
                  <div className="flex justify-between text-white/45">
                    <span>Subtotal</span>
                    <span>{formatCurrency(detail.subtotal)}</span>
                  </div>
                  {Number(detail.discountAmount ?? 0) > 0 && (
                    <div className="flex justify-between text-white/45">
                      <span>Discount</span>
                      <span>- {formatCurrency(detail.discountAmount ?? 0)}</span>
                    </div>
                  )}
                  {Number(detail.taxRate ?? 0) > 0 && (
                    <div className="flex justify-between text-white/45">
                      <span>VAT ({Number(detail.taxRate)}%)</span>
                      <span>{formatCurrency(detail.taxAmount ?? 0)}</span>
                    </div>
                  )}
                  <div
                    className="flex justify-between border-t pt-2 text-sm font-bold text-white"
                    style={{ borderColor: 'rgba(255,255,255,0.08)' }}
                  >
                    <span>Total</span>
                    <span className="text-emerald-300">{formatCurrency(detail.totalAmount)}</span>
                  </div>
                </div>

                {(detail.notes || detail.terms) && (
                  <div className="glass rounded-xl p-3 text-[11px] leading-relaxed text-white/45">
                    {detail.notes && <p>{detail.notes}</p>}
                    {detail.terms && <p className="mt-1.5 text-white/35">{detail.terms}</p>}
                  </div>
                )}
              </div>

              <div
                className="flex flex-wrap items-center gap-2 px-6 py-4"
                style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}
              >
                <button
                  onClick={() => handlePdf(detail)}
                  className="flex h-8 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[11px] font-semibold text-white/70 hover:bg-white/10 hover:text-white"
                >
                  <Download size={13} /> PDF
                </button>
                <button
                  onClick={() => handlePdf(detail, true)}
                  className="flex h-8 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[11px] font-semibold text-white/70 hover:bg-white/10 hover:text-white"
                >
                  <Printer size={13} /> Print
                </button>

                {canEditInvoice && detail.type === 'PROFORMA' && detail.status !== 'CONVERTED' && (
                  <button
                    onClick={() => convertMutation.mutate(detail.id)}
                    disabled={convertMutation.isPending}
                    className="flex h-8 items-center gap-1.5 rounded-lg border border-violet-400/30 bg-violet-500/10 px-3 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/20 disabled:opacity-40"
                  >
                    <ArrowRight size={13} /> Convert to invoice
                  </button>
                )}

                {canEditInvoice && detail.type === 'INVOICE' && detail.status === 'ISSUED' && (
                  <button
                    onClick={() => statusMutation.mutate({ id: detail.id, status: 'PAID' })}
                    disabled={statusMutation.isPending}
                    className="flex h-8 items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-40"
                  >
                    <CheckCircle size={13} /> Mark paid
                  </button>
                )}

                {canEditInvoice && detail.status === 'DRAFT' && (
                  <button
                    onClick={() => statusMutation.mutate({ id: detail.id, status: 'ISSUED' })}
                    disabled={statusMutation.isPending}
                    className="flex h-8 items-center gap-1.5 rounded-lg border border-blue-400/30 bg-blue-500/10 px-3 text-[11px] font-semibold text-blue-200 hover:bg-blue-500/20 disabled:opacity-40"
                  >
                    <CheckCircle size={13} /> Issue
                  </button>
                )}

                {canEditInvoice &&
                  (detail.status === 'DRAFT' || detail.status === 'ISSUED') && (
                    <button
                      onClick={() => {
                        if (window.confirm('Cancel this document? This cannot be undone.')) {
                          statusMutation.mutate({ id: detail.id, status: 'CANCELLED' });
                        }
                      }}
                      className="flex h-8 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[11px] font-semibold text-white/50 hover:border-rose-400/30 hover:text-rose-300"
                    >
                      <XCircle size={13} /> Cancel
                    </button>
                  )}

                {canCreateInvoice && (
                  <button
                    onClick={() => duplicateMutation.mutate(detail.id)}
                    disabled={duplicateMutation.isPending}
                    className="flex h-8 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[11px] font-semibold text-white/50 hover:bg-white/10 hover:text-white disabled:opacity-40"
                  >
                    <Copy size={13} /> Duplicate
                  </button>
                )}

                {canEditInvoice &&
                  (detail.status === 'DRAFT' || detail.status === 'ISSUED') && (
                    <button
                      onClick={() => openEdit(detail.id)}
                      className="ml-auto flex h-8 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[11px] font-semibold text-white/70 hover:bg-white/10 hover:text-white"
                    >
                      <PencilSimple size={13} /> Edit
                    </button>
                  )}

                {canDeleteInvoice &&
                  (detail.status === 'DRAFT' || detail.status === 'CANCELLED') && (
                    <button
                      onClick={() => {
                        if (window.confirm('Delete this document permanently?')) {
                          deleteMutation.mutate(detail.id);
                        }
                      }}
                      disabled={deleteMutation.isPending}
                      className="flex h-8 items-center gap-1.5 rounded-lg border border-rose-400/25 px-3 text-[11px] font-semibold text-rose-300/80 hover:bg-rose-500/10 disabled:opacity-40"
                    >
                      <Trash size={13} /> Delete
                    </button>
                  )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </RoleGuard>
  );
}
