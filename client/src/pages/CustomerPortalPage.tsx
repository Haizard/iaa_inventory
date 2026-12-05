import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, Download, FileText, SignOut, Receipt, Warning } from '@phosphor-icons/react';
import customerApi from '@/lib/customer-api';
import { useCustomerAuthStore } from '@/store/customer-auth.store';
import { formatCurrency, formatDate } from '@/lib/utils';
import { generateInvoicePDF } from '@/lib/pdf';
import { toast } from '@/hooks/use-toast';

interface PortalInvoice {
  id: string;
  number: string;
  type: 'PROFORMA' | 'INVOICE';
  status: string;
  currency: string;
  issueDate: string;
  dueDate: string | null;
  validUntil: string | null;
  totalAmount: number;
  amountPaid: number;
  balance: number;
  customerName: string;
  daysUntilDue: number | null;
  isOverdue: boolean;
  isDueSoon: boolean;
  items: any[];
}

interface PortalReminder {
  id: string;
  channel: string;
  message: string;
  sentAt: string;
  invoice: { id: string; number: string; totalAmount: number };
}

interface PortalSummary {
  invoiceCount: number;
  outstanding: number;
  overdue: number;
  dueSoon: number;
  nextDue: string | null;
}

export default function CustomerPortalPage() {
  const navigate = useNavigate();
  const customer = useCustomerAuthStore((s) => s.customer);
  const logout = useCustomerAuthStore((s) => s.logout);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const { data: summary } = useQuery<PortalSummary>({
    queryKey: ['portal-summary'],
    queryFn: () => customerApi.get('/customer-portal/summary').then((r) => r.data),
  });

  const { data: invoices = [], isLoading } = useQuery<PortalInvoice[]>({
    queryKey: ['portal-invoices'],
    queryFn: () => customerApi.get('/customer-portal/invoices').then((r) => r.data),
  });

  const { data: reminders = [] } = useQuery<PortalReminder[]>({
    queryKey: ['portal-reminders'],
    queryFn: () => customerApi.get('/customer-portal/reminders').then((r) => r.data),
  });

  const handleLogout = () => {
    logout();
    navigate('/portal/login', { replace: true });
  };

  const handleDownload = async (invoice: PortalInvoice) => {
    setDownloadingId(invoice.id);
    try {
      await generateInvoicePDF(invoice as any);
    } catch {
      toast({ title: 'Could not generate PDF', variant: 'destructive' });
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="min-h-screen p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Customer Portal</h1>
            <p className="text-sm text-white/50 mt-1">
              Welcome back, {customer?.name || 'customer'}. Your invoices and payment reminders are below.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/" className="text-xs text-white/50 hover:text-white">Store</Link>
            <button
              onClick={handleLogout}
              className="flex h-9 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs font-medium text-white/60 transition-colors hover:text-white"
            >
              <SignOut size={14} /> Sign out
            </button>
          </div>
        </div>

        {(summary?.overdue ?? 0) > 0 && (
          <div className="flex items-start gap-3 rounded-2xl border border-rose-500/20 bg-rose-500/10 px-5 py-4 text-rose-200">
            <Warning size={20} weight="bold" className="mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-semibold">You have {summary?.overdue} overdue invoice{summary?.overdue === 1 ? '' : 's'}</p>
              <p className="text-xs text-rose-200/70 mt-1">Please settle the outstanding balance at your earliest convenience.</p>
            </div>
          </div>
        )}
        {(summary?.dueSoon ?? 0) > 0 && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-500/20 bg-amber-500/10 px-5 py-4 text-amber-200">
            <Bell size={20} weight="bold" className="mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-semibold">{summary?.dueSoon} invoice{summary?.dueSoon === 1 ? '' : 's'} due within 7 days</p>
              {summary?.nextDue && <p className="text-xs text-amber-200/70 mt-1">Next due date: {formatDate(summary.nextDue)}</p>}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { label: 'Documents', value: summary?.invoiceCount ?? 0, icon: FileText, color: 'text-blue-400' },
            { label: 'Outstanding', value: formatCurrency(summary?.outstanding ?? 0), icon: Receipt, color: 'text-emerald-400' },
            { label: 'Overdue', value: summary?.overdue ?? 0, icon: Warning, color: 'text-rose-400' },
            { label: 'Due soon', value: summary?.dueSoon ?? 0, icon: Bell, color: 'text-amber-400' },
          ].map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="glass rounded-2xl p-5">
              <Icon size={20} weight="bold" className={color} />
              <p className="mt-4 text-xl font-bold text-white">{value}</p>
              <p className="mt-1 text-[10px] uppercase tracking-widest text-white/40">{label}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="glass rounded-2xl overflow-hidden lg:col-span-2">
            <div className="px-6 py-4 border-b border-white/8">
              <h2 className="text-sm font-semibold text-white/80">Your invoices</h2>
            </div>
            {isLoading ? (
              <div className="flex justify-center py-16">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500/30 border-t-blue-400" />
              </div>
            ) : invoices.length === 0 ? (
              <div className="py-16 text-center text-sm text-white/30">No invoices have been issued to your account yet.</div>
            ) : (
              <div className="divide-y divide-white/5">
                {invoices.map((invoice) => (
                  <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-white">{invoice.number}</p>
                        <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white/40">
                          {invoice.type}
                        </span>
                        {invoice.isOverdue && (
                          <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">Overdue</span>
                        )}
                        {invoice.isDueSoon && (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">Due soon</span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-white/40">
                        Issued {formatDate(invoice.issueDate)} · {invoice.dueDate || invoice.validUntil ? `Due ${formatDate((invoice.dueDate || invoice.validUntil)!)}` : 'No due date'}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-sm font-bold text-emerald-300">{formatCurrency(invoice.balance)}</p>
                        <p className="text-[10px] uppercase tracking-widest text-white/30">Balance</p>
                      </div>
                      <button
                        onClick={() => handleDownload(invoice)}
                        disabled={downloadingId === invoice.id}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 text-white/40 transition-colors hover:text-emerald-400 hover:bg-emerald-500/10 disabled:opacity-50"
                        title="Download PDF"
                      >
                        <Download size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass rounded-2xl p-6">
            <div className="mb-4 flex items-center gap-2">
              <Bell size={18} weight="bold" className="text-amber-400" />
              <h2 className="text-sm font-semibold text-white/80">Payment reminders</h2>
            </div>
            {reminders.length === 0 ? (
              <p className="text-xs text-white/30">No reminders yet. We will show them here when an invoice is due soon or overdue.</p>
            ) : (
              <div className="space-y-4">
                {reminders.map((reminder) => (
                  <div key={reminder.id} className="rounded-xl border border-white/8 bg-white/3 p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-bold text-white/70">{reminder.invoice.number}</span>
                      <span className="text-[10px] text-white/30">{formatDate(reminder.sentAt)}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-white/50">{reminder.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
