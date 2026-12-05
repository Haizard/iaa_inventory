export interface ReminderInvoice {
  number: string;
  type: string;
  status: string;
  customerName: string;
  currency: string;
  totalAmount: number | string | { toString(): string };
  amountPaid: number | string | { toString(): string };
  dueDate: Date | null;
  validUntil: Date | null;
}

const money = (value: ReminderInvoice['totalAmount']): string =>
  Math.round(Number(value)).toLocaleString('en-US');

const date = (value: Date | null): string =>
  value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'the agreed date';

/**
 * Builds the human-readable reminder text shared by manual WhatsApp reminders
 * and the daily in-app reminder job.
 */
export function buildReminderMessage(invoice: ReminderInvoice, reason: 'OVERDUE' | 'DUE_SOON' | 'MANUAL'): string {
  const balance = Math.max(Number(invoice.totalAmount) - Number(invoice.amountPaid), 0);
  const targetDate = invoice.dueDate ?? invoice.validUntil;
  const document = invoice.type === 'PROFORMA' ? 'proforma invoice' : 'invoice';

  if (reason === 'OVERDUE') {
    return `Hello ${invoice.customerName}, this is a friendly reminder from Midrock Hardware that ${document} ${invoice.number} for ${invoice.currency} ${money(invoice.totalAmount)} was due on ${date(targetDate)} and still has a balance of ${invoice.currency} ${money(balance)}. Please settle at your earliest convenience. Thank you.`;
  }

  if (reason === 'DUE_SOON') {
    return `Hello ${invoice.customerName}, this is a friendly reminder from Midrock Hardware that ${document} ${invoice.number} for ${invoice.currency} ${money(invoice.totalAmount)} is due on ${date(targetDate)}. Outstanding balance: ${invoice.currency} ${money(balance)}. Thank you.`;
  }

  return `Hello ${invoice.customerName}, regarding ${document} ${invoice.number}: total ${invoice.currency} ${money(invoice.totalAmount)}, outstanding balance ${invoice.currency} ${money(balance)}${targetDate ? `, due ${date(targetDate)}` : ''}. Please let us know if you have any questions. Thank you.`;
}

export function daysUntil(value: Date | null): number | null {
  if (!value) return null;
  const target = new Date(value);
  target.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}
