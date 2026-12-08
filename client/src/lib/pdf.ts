import jsPDF from 'jspdf';
import { buildReceiptHtml, type ReceiptSale } from '@/components/SaleReceipt';
import type { FocusItem, IntelligenceReport } from './report-types';

// ─── colour palette ───────────────────────────────────────────────────────────
const C = {
  bg:        [8,  13, 32]  as [number,number,number],
  card:      [18, 26, 58]  as [number,number,number],
  accent:    [59, 130,246] as [number,number,number],
  accentAlt: [99, 102,241] as [number,number,number],
  text:      [255,255,255] as [number,number,number],
  muted:     [150,160,190] as [number,number,number],
  success:   [16, 185,129] as [number,number,number],
  warning:   [245,158, 11] as [number,number,number],
  danger:    [239, 68, 68] as [number,number,number],
  divider:   [40,  52, 90] as [number,number,number],
};

function getLogoDataUrl(): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width  = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d')!.drawImage(img, 0, 0);
      resolve(canvas.toDataURL('image/jpeg'));
    };
    img.onerror = () => resolve('');
    img.src = '/midrock-logo.jpg';
  });
}

function drawHeader(doc: jsPDF, logoData: string, title: string, subtitle: string) {
  const W = doc.internal.pageSize.getWidth();

  // full-width dark background
  doc.setFillColor(...C.bg);
  doc.rect(0, 0, W, 38, 'F');

  // accent bar at top
  doc.setFillColor(...C.accent);
  doc.rect(0, 0, W, 3, 'F');

  // logo
  if (logoData) {
    try { doc.addImage(logoData, 'JPEG', 14, 8, 22, 22); } catch (_) {/* skip */}
  }

  // company text
  doc.setTextColor(...C.text);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('Midrock Hardware', logoData ? 40 : 14, 17);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...C.muted);
  doc.text('Inventory & Supply — Arusha, Tanzania', logoData ? 40 : 14, 24);

  // right-side title block
  doc.setFillColor(...C.accentAlt);
  doc.roundedRect(W - 72, 7, 58, 24, 3, 3, 'F');
  doc.setTextColor(...C.text);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(title, W - 43, 18, { align: 'center' });
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(subtitle, W - 43, 26, { align: 'center' });

  // divider line
  doc.setDrawColor(...C.divider);
  doc.setLineWidth(0.4);
  doc.line(14, 42, W - 14, 42);
}

function drawFooter(doc: jsPDF) {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  doc.setFillColor(...C.bg);
  doc.rect(0, H - 14, W, 14, 'F');
  doc.setDrawColor(...C.divider);
  doc.setLineWidth(0.4);
  doc.line(14, H - 14, W - 14, H - 14);
  doc.setFontSize(7);
  doc.setTextColor(...C.muted);
  doc.setFont('helvetica', 'normal');
  doc.text(`Generated: ${new Date().toLocaleString()}`, 14, H - 5);
  doc.text('Midrock Hardware — Inventory', W / 2, H - 5, { align: 'center' });
  doc.text(`Page ${doc.getCurrentPageInfo().pageNumber}`, W - 14, H - 5, { align: 'right' });
}

// ─── Row colours ─────────────────────────────────────────────────────────────
function rowBg(i: number): [number,number,number] {
  return i % 2 === 0 ? [18, 26, 58] : [22, 32, 68];
}

// ─── Table renderer ──────────────────────────────────────────────────────────
interface ColDef { header: string; key: string; width: number; align?: 'left'|'right'|'center'; color?: (v: any) => [number,number,number] }

function drawTable(
  doc: jsPDF,
  cols: ColDef[],
  rows: Record<string, any>[],
  startY: number
): number {
  const W  = doc.internal.pageSize.getWidth();
  const PH = doc.internal.pageSize.getHeight();
  const marginL = 14;
  const rowH    = 8;
  const headH   = 9;
  let y = startY;

  // header row
  doc.setFillColor(...C.accent);
  doc.rect(marginL, y, W - marginL * 2, headH, 'F');
  doc.setTextColor(...C.text);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  let x = marginL + 3;
  for (const col of cols) {
    doc.text(col.header, col.align === 'right' ? x + col.width - 4 : x, y + 6.3, { align: col.align ?? 'left', maxWidth: col.width - 4 });
    x += col.width;
  }
  y += headH;

  // data rows
  for (let i = 0; i < rows.length; i++) {
    if (y + rowH > PH - 20) {
      drawFooter(doc);
      doc.addPage();
      doc.setFillColor(...C.bg);
      doc.rect(0, 0, W, PH, 'F');
      y = 16;
      // repeat header
      doc.setFillColor(...C.accent);
      doc.rect(marginL, y, W - marginL * 2, headH, 'F');
      doc.setTextColor(...C.text);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      x = marginL + 3;
      for (const col of cols) {
        doc.text(col.header, col.align === 'right' ? x + col.width - 4 : x, y + 6.3, { align: col.align ?? 'left', maxWidth: col.width - 4 });
        x += col.width;
      }
      y += headH;
    }
    const row = rows[i];
    doc.setFillColor(...rowBg(i));
    doc.rect(marginL, y, W - marginL * 2, rowH, 'F');
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    x = marginL + 3;
    for (const col of cols) {
      const val = row[col.key] ?? '';
      const clr = col.color ? col.color(val) : C.muted;
      doc.setTextColor(...clr);
      doc.text(String(val), col.align === 'right' ? x + col.width - 4 : x, y + 5.5, { align: col.align ?? 'left', maxWidth: col.width - 4 });
      x += col.width;
    }
    y += rowH;
  }

  return y;
}

// ─── Summary box ─────────────────────────────────────────────────────────────
function drawSummaryBox(doc: jsPDF, items: { label: string; value: string }[], startY: number): number {
  const W = doc.internal.pageSize.getWidth();
  const boxW = (W - 28) / Math.min(items.length, 4);
  const boxH = 22;
  for (let i = 0; i < items.length; i++) {
    const bx = 14 + i * boxW;
    doc.setFillColor(...C.card);
    doc.roundedRect(bx, startY, boxW - 3, boxH, 2, 2, 'F');
    doc.setFillColor(...C.accent);
    doc.rect(bx, startY, 2, boxH, 'F');
    doc.setTextColor(...C.muted);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.text(items[i].label, bx + 6, startY + 8);
    doc.setTextColor(...C.text);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text(items[i].value, bx + 6, startY + 17);
  }
  return startY + boxH + 6;
}

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC GENERATORS
// ─────────────────────────────────────────────────────────────────────────────

/** Sales receipt for a single sale */
export async function generateSaleReceipt(sale: any) {
  const doc = new jsPDF({ unit: 'mm', format: 'a5', orientation: 'portrait' });
  const W   = doc.internal.pageSize.getWidth();
  const logoData = await getLogoDataUrl();

  doc.setFillColor(...C.bg);
  doc.rect(0, 0, W, doc.internal.pageSize.getHeight(), 'F');

  drawHeader(doc, logoData, 'RECEIPT', sale.invoiceNo);

  let y = 50;

  // meta
  const meta = [
    ['Date',     new Date(sale.createdAt).toLocaleString()],
    ['Customer', sale.customer?.name ?? 'Walk-in'],
    ['Cashier',  sale.user?.name ?? '—'],
    ['Status',   sale.status],
  ];
  doc.setFontSize(8);
  for (const [k, v] of meta) {
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.muted);   doc.text(k + ':', 14, y);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.text);  doc.text(String(v), 48, y);
    y += 6;
  }
  y += 4;

  // items table
  y = drawTable(doc, [
    { header: 'Item',       key: 'name',      width: 60 },
    { header: 'Qty',        key: 'qty',       width: 18, align: 'right' },
    { header: 'Unit Price', key: 'unitPrice', width: 36, align: 'right', color: () => C.muted },
    { header: 'Subtotal',   key: 'subtotal',  width: 36, align: 'right', color: () => C.success },
  ], sale.items.map((i: any) => ({
    name:      i.product?.name ?? i.productName ?? '—',
    qty:       i.quantity,
    unitPrice: `TZS ${Number(i.unitPrice).toLocaleString()}`,
    subtotal:  `TZS ${Number(i.subtotal ?? i.quantity * i.unitPrice).toLocaleString()}`,
  })), y);

  // totals
  y += 4;
  const totals = [
    ['Total', `TZS ${Number(sale.totalAmount).toLocaleString()}`],
  ];
  for (const [k, v] of totals) {
    doc.setFillColor(...C.accentAlt);
    doc.roundedRect(W - 80, y - 5, 66, 11, 2, 2, 'F');
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.text);
    doc.setFontSize(9);
    doc.text(k, W - 74, y + 2);
    doc.text(v, W - 14, y + 2, { align: 'right' });
    y += 14;
  }

  drawFooter(doc);
  doc.save(`receipt-${sale.invoiceNo}.pdf`);
}

/** Sales report PDF */
export async function generateSalesReportPDF(data: any, from: string, to: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const W   = doc.internal.pageSize.getWidth();
  const PH  = doc.internal.pageSize.getHeight();
  const logoData = await getLogoDataUrl();

  doc.setFillColor(...C.bg);
  doc.rect(0, 0, W, PH, 'F');

  drawHeader(doc, logoData, 'SALES REPORT', `${from}  →  ${to}`);

  let y = 50;
  y = drawSummaryBox(doc, [
    { label: 'Total Revenue',   value: `TZS ${Number(data.summary.totalRevenue).toLocaleString()}` },
    { label: 'Transactions',    value: String(data.summary.totalTransactions) },
    { label: 'Completed',       value: String(data.summary.completedCount) },
    { label: 'Cancelled',       value: String(data.summary.cancelledCount) },
  ], y);

  y = drawTable(doc, [
    { header: 'Invoice #',    key: 'invoiceNo',  width: 36 },
    { header: 'Date',         key: 'date',       width: 46 },
    { header: 'Customer',     key: 'customer',   width: 52 },
    { header: 'Recorded By',  key: 'user',       width: 46 },
    { header: 'Total (TZS)',  key: 'total',      width: 44, align: 'right', color: () => C.success },
    { header: 'Status',       key: 'status',     width: 30 },
  ], data.sales.map((s: any) => ({
    invoiceNo: s.invoiceNo,
    date:      new Date(s.createdAt).toLocaleDateString(),
    customer:  s.customer?.name ?? 'Walk-in',
    user:      s.user?.name ?? '—',
    total:     Number(s.totalAmount).toLocaleString(),
    status:    s.status,
  })), y);

  drawFooter(doc);
  doc.save(`sales-report-${from}-${to}.pdf`);
}

/** Purchases report PDF */
export async function generatePurchasesReportPDF(data: any, from: string, to: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const W   = doc.internal.pageSize.getWidth();
  const PH  = doc.internal.pageSize.getHeight();
  const logoData = await getLogoDataUrl();

  doc.setFillColor(...C.bg);
  doc.rect(0, 0, W, PH, 'F');

  drawHeader(doc, logoData, 'PURCHASES REPORT', `${from}  →  ${to}`);

  let y = 50;
  y = drawSummaryBox(doc, [
    { label: 'Total Cost',   value: `TZS ${Number(data.summary.totalCost).toLocaleString()}` },
    { label: 'Total Orders', value: String(data.summary.totalOrders) },
    { label: 'Received',     value: String(data.summary.receivedCount) },
  ], y);

  y = drawTable(doc, [
    { header: 'Reference #', key: 'referenceNo', width: 44 },
    { header: 'Date',        key: 'date',        width: 46 },
    { header: 'Supplier',    key: 'supplier',    width: 66 },
    { header: 'Total (TZS)', key: 'total',       width: 54, align: 'right', color: () => C.warning },
    { header: 'Status',      key: 'status',      width: 34 },
  ], data.purchases.map((p: any) => ({
    referenceNo: p.referenceNo,
    date:        new Date(p.createdAt).toLocaleDateString(),
    supplier:    p.supplier?.name ?? '—',
    total:       Number(p.totalAmount).toLocaleString(),
    status:      p.status,
  })), y);

  drawFooter(doc);
  doc.save(`purchases-report-${from}-${to}.pdf`);
}

/** Stock report PDF */
export async function generateStockReportPDF(data: any) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const W   = doc.internal.pageSize.getWidth();
  const PH  = doc.internal.pageSize.getHeight();
  const logoData = await getLogoDataUrl();

  doc.setFillColor(...C.bg);
  doc.rect(0, 0, W, PH, 'F');

  drawHeader(doc, logoData, 'STOCK REPORT', new Date().toLocaleDateString());

  let y = 50;
  y = drawSummaryBox(doc, [
    { label: 'Total Products', value: String(data.summary.totalProducts) },
    { label: 'Low Stock',      value: String(data.summary.lowStock) },
    { label: 'Out of Stock',   value: String(data.summary.outOfStock) },
    { label: 'Stock Value',    value: `TZS ${Number(data.summary.totalStockValue).toLocaleString()}` },
  ], y);

  const statusColor = (v: string): [number,number,number] =>
    v === 'OK' ? C.success : v === 'LOW STOCK' ? C.warning : C.danger;

  y = drawTable(doc, [
    { header: 'Product',      key: 'name',       width: 64 },
    { header: 'SKU',          key: 'sku',        width: 36 },
    { header: 'Category',     key: 'category',   width: 40 },
    { header: 'Qty',          key: 'qty',        width: 22, align: 'right' },
    { header: 'Min Stock',    key: 'minStock',   width: 24, align: 'right' },
    { header: 'Cost Price',   key: 'costPrice',  width: 36, align: 'right' },
    { header: 'Stock Value',  key: 'stockValue', width: 40, align: 'right', color: () => C.text },
    { header: 'Status',       key: 'status',     width: 28, color: statusColor },
  ], data.products.map((p: any) => {
    const status = p.quantity === 0 ? 'OUT OF STOCK' : p.quantity <= p.minStock ? 'LOW STOCK' : 'OK';
    return {
      name:       p.name,
      sku:        p.sku,
      category:   p.category?.name ?? '—',
      qty:        p.quantity,
      minStock:   p.minStock,
      costPrice:  Number(p.costPrice).toLocaleString(),
      stockValue: (Number(p.costPrice) * p.quantity).toLocaleString(),
      status,
    };
  }), y);

  drawFooter(doc);
  doc.save(`stock-report-${new Date().toISOString().split('T')[0]}.pdf`);
}

/** Purchase order receipt */
export async function generatePurchaseReceipt(purchase: any) {
  const doc = new jsPDF({ unit: 'mm', format: 'a5', orientation: 'portrait' });
  const W   = doc.internal.pageSize.getWidth();
  const logoData = await getLogoDataUrl();

  doc.setFillColor(...C.bg);
  doc.rect(0, 0, W, doc.internal.pageSize.getHeight(), 'F');

  drawHeader(doc, logoData, 'PURCHASE ORDER', purchase.referenceNo);

  let y = 50;
  const meta = [
    ['Date',     new Date(purchase.createdAt).toLocaleString()],
    ['Supplier', purchase.supplier?.name ?? '—'],
    ['Recorded', purchase.user?.name ?? '—'],
    ['Status',   purchase.status],
  ];
  doc.setFontSize(8);
  for (const [k, v] of meta) {
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.muted);  doc.text(k + ':', 14, y);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.text); doc.text(String(v), 48, y);
    y += 6;
  }
  y += 4;

  y = drawTable(doc, [
    { header: 'Product',    key: 'name',      width: 60 },
    { header: 'Qty',        key: 'qty',       width: 18, align: 'right' },
    { header: 'Unit Cost',  key: 'unitCost',  width: 36, align: 'right', color: () => C.muted },
    { header: 'Subtotal',   key: 'subtotal',  width: 36, align: 'right', color: () => C.warning },
  ], (purchase.items ?? []).map((i: any) => ({
    name:     i.product?.name ?? i.productName ?? '—',
    qty:      i.quantity,
    unitCost: `TZS ${Number(i.unitCost).toLocaleString()}`,
    subtotal: `TZS ${Number(i.subtotal ?? i.quantity * i.unitCost).toLocaleString()}`,
  })), y);

  y += 4;
  doc.setFillColor(...C.accentAlt);
  doc.roundedRect(W - 80, y - 5, 66, 11, 2, 2, 'F');
  doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.text); doc.setFontSize(9);
  doc.text('Total', W - 74, y + 2);
  doc.text(`TZS ${Number(purchase.totalAmount).toLocaleString()}`, W - 14, y + 2, { align: 'right' });

  drawFooter(doc);
  doc.save(`purchase-order-${purchase.referenceNo}.pdf`);
}

/** Print a receipt (opens a print-friendly window) */
export function printReceiptHtml(sale: ReceiptSale) {
  const win = window.open('', '_blank', 'width=380,height=680');
  if (!win) return;
  win.document.open();
  win.document.write(buildReceiptHtml(sale));
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
  }, 400);
}

// ─────────────────────────────────────────────────────────────────────────────
// INVOICES & PROFORMA INVOICES
// ─────────────────────────────────────────────────────────────────────────────

const INK: [number, number, number] = [17, 24, 39];
const BRAND: [number, number, number] = [43, 75, 255];
const SOFT: [number, number, number] = [107, 114, 128];
const LINE: [number, number, number] = [226, 232, 240];
const LIGHT: [number, number, number] = [246, 248, 252];

export interface InvoiceDocument {
  number: string;
  type: 'PROFORMA' | 'INVOICE';
  status: string;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  customerAddress?: string | null;
  issueDate: string | Date;
  dueDate?: string | Date | null;
  validUntil?: string | Date | null;
  currency?: string | null;
  subtotal: number | string;
  discountAmount?: number | string | null;
  taxRate?: number | string | null;
  taxAmount?: number | string | null;
  totalAmount: number | string;
  amountPaid?: number | string | null;
  paymentMethod?: string | null;
  notes?: string | null;
  terms?: string | null;
  items: {
    name: string;
    description?: string | null;
    quantity: number | string;
    unit?: string | null;
    unitPrice: number | string;
    subtotal: number | string;
  }[];
}

const invoiceStatusStyle: Record<string, { label: string; color: [number, number, number]; bg: [number, number, number] }> = {
  DRAFT:     { label: 'DRAFT',     color: [100, 116, 139], bg: [241, 245, 249] },
  ISSUED:    { label: 'ISSUED',    color: [37, 99, 235],   bg: [219, 234, 254] },
  PAID:      { label: 'PAID',      color: [4, 120, 87],    bg: [209, 250, 229] },
  CANCELLED: { label: 'CANCELLED', color: [185, 28, 28],   bg: [254, 226, 226] },
  CONVERTED: { label: 'CONVERTED', color: [79, 70, 229],   bg: [224, 231, 255] },
};

const invoiceMoney = (value: number | string | null | undefined, currency = 'TZS') =>
  `${currency} ${Number(value ?? 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

const invoiceDate = (value: string | Date | null | undefined) =>
  value
    ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';

function buildInvoiceDoc(invoice: InvoiceDocument): Promise<jsPDF> {
  return getLogoDataUrl().then((logoData) => {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    const margin = 14;
    const contentW = W - margin * 2;
    const currency = invoice.currency || 'TZS';
    const isProforma = invoice.type === 'PROFORMA';

    const drawPageChrome = (page: number) => {
      // top accent
      doc.setFillColor(...BRAND);
      doc.rect(0, 0, W, 4, 'F');

      // footer
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.3);
      doc.line(margin, H - 18, W - margin, H - 18);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...SOFT);
      doc.text('Midrock Hardware Ltd · Njiro Road, Arusha, Tanzania', margin, H - 11);
      doc.text('+255 712 000 000 · sales@midrockhardware.co.tz', margin, H - 7);
      doc.text(`Page ${page}`, W - margin, H - 7, { align: 'right' });
    };

    drawPageChrome(1);

    // ── Brand header ──
    if (logoData) {
      try { doc.addImage(logoData, 'JPEG', margin, 12, 20, 20); } catch { /* skip */ }
    }
    const textX = logoData ? margin + 25 : margin;
    doc.setTextColor(...INK);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text('Midrock Hardware Ltd', textX, 20);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...SOFT);
    doc.text('Njiro Road, Arusha · Tanzania', textX, 26.5);
    doc.text('+255 712 000 000 · sales@midrockhardware.co.tz', textX, 31.5);

    // document title (right)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(...BRAND);
    doc.text(isProforma ? 'PROFORMA INVOICE' : 'INVOICE', W - margin, 21, { align: 'right' });
    doc.setFontSize(10);
    doc.setTextColor(...INK);
    doc.text(invoice.number, W - margin, 28, { align: 'right' });

    const style = invoiceStatusStyle[invoice.status] ?? invoiceStatusStyle.DRAFT;
    doc.setFillColor(...style.bg);
    doc.roundedRect(W - margin - 30, 31.5, 30, 7, 2, 2, 'F');
    doc.setTextColor(...style.color);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.text(style.label, W - margin - 15, 36.4, { align: 'center' });

    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.4);
    doc.line(margin, 40, W - margin, 40);

    let y = 50;

    // ── Bill to + meta ──
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...SOFT);
    doc.text('BILL TO', margin, y);

    doc.setFontSize(11);
    doc.setTextColor(...INK);
    doc.text(invoice.customerName || 'Customer', margin, y + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...SOFT);
    let billY = y + 11.5;
    const billLines = [
      invoice.customerAddress,
      invoice.customerPhone,
      invoice.customerEmail,
    ].filter(Boolean) as string[];
    for (const line of billLines) {
      const wrapped = doc.splitTextToSize(line, 95);
      doc.text(wrapped, margin, billY);
      billY += wrapped.length * 4.2;
    }

    // meta block (right)
    const metaX = W - margin - 72;
    const metaLabelX = metaX + 2;
    const metaValueX = W - margin - 2;
    const meta: [string, string][] = [
      ['Issue date', invoiceDate(invoice.issueDate)],
      [isProforma ? 'Valid until' : 'Due date', invoiceDate(isProforma ? invoice.validUntil : invoice.dueDate)],
      ['Currency', currency],
    ];

    let metaY = y - 1;
    for (const [label, value] of meta) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...SOFT);
      doc.text(label, metaLabelX, metaY);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...INK);
      doc.text(value, metaValueX, metaY, { align: 'right' });
      metaY += 6;
    }

    y = Math.max(billY, metaY) + 6;

    // ── Items table ──
    const columns = [
      { label: '#',        width: 8,  align: 'left'  as const },
      { label: 'Description', width: 84, align: 'left' as const },
      { label: 'Qty',      width: 14, align: 'right' as const },
      { label: 'Unit',     width: 14, align: 'left'  as const },
      { label: 'Unit price', width: 32, align: 'right' as const },
      { label: 'Amount',   width: 30, align: 'right' as const },
    ];

    const drawTableHead = (startY: number) => {
      doc.setFillColor(...BRAND);
      doc.rect(margin, startY, contentW, 8, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      let x = margin + 3;
      for (const column of columns) {
        doc.text(column.label, column.align === 'right' ? x + column.width - 6 : x, startY + 5.4, {
          align: column.align,
        });
        x += column.width;
      }
      return startY + 8;
    };

    y = drawTableHead(y);

    const ensureSpace = (needed: number) => {
      if (y + needed <= H - 24) return;
      drawPageChrome(doc.getNumberOfPages());
      doc.addPage();
      drawPageChrome(doc.getNumberOfPages());
      y = 20;
      y = drawTableHead(y);
    };

    invoice.items.forEach((item, index) => {
      const description = doc.splitTextToSize(item.name || 'Item', 80);
      const detail = item.description ? doc.splitTextToSize(item.description, 80) : [];
      const rowHeight = Math.max(8, description.length * 4 + detail.length * 3.4 + 4);
      ensureSpace(rowHeight);

      if (index % 2 === 0) {
        doc.setFillColor(...LIGHT);
        doc.rect(margin, y, contentW, rowHeight, 'F');
      }

      doc.setTextColor(...INK);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);

      const cellY = y + 5;
      doc.text(String(index + 1), margin + 3, cellY);

      doc.setFont('helvetica', 'bold');
      doc.text(description, margin + 11, cellY);
      if (detail.length) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(...SOFT);
        doc.text(detail, margin + 11, cellY + description.length * 4 + 1);
        doc.setFontSize(8);
        doc.setTextColor(...INK);
      }

      const qtyX = margin + 8 + 84;
      const unitX = qtyX + 14;
      const priceX = unitX + 14;
      const amountX = priceX + 32;
      doc.setFont('helvetica', 'normal');
      doc.text(Number(item.quantity).toLocaleString(), qtyX + 14 - 6, cellY, { align: 'right' });
      doc.text(item.unit || 'pcs', unitX, cellY);
      doc.text(invoiceMoney(item.unitPrice, '').trim(), priceX + 32 - 6, cellY, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(invoiceMoney(item.subtotal, '').trim(), amountX + 30 - 6, cellY, { align: 'right' });

      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.2);
      doc.line(margin, y + rowHeight, W - margin, y + rowHeight);
      y += rowHeight;
    });

    // ── Totals ──
    ensureSpace(60);
    y += 6;

    const totalsX = W - margin - 78;
    const totalsW = 78;
    const totalRows: [string, string][] = [
      ['Subtotal', invoiceMoney(invoice.subtotal, currency)],
    ];
    if (Number(invoice.discountAmount ?? 0) > 0) {
      totalRows.push(['Discount', `- ${invoiceMoney(invoice.discountAmount, currency)}`]);
    }
    if (Number(invoice.taxRate ?? 0) > 0) {
      totalRows.push([`VAT (${Number(invoice.taxRate)}%)`, invoiceMoney(invoice.taxAmount, currency)]);
    }

    for (const [label, value] of totalRows) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...SOFT);
      doc.text(label, totalsX + 3, y);
      doc.setTextColor(...INK);
      doc.text(value, totalsX + totalsW - 3, y, { align: 'right' });
      y += 6;
    }

    doc.setFillColor(...BRAND);
    doc.roundedRect(totalsX, y - 1, totalsW, 10, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(isProforma ? 'TOTAL' : 'TOTAL DUE', totalsX + 3, y + 5.5);
    doc.setFontSize(10);
    doc.text(invoiceMoney(invoice.totalAmount, currency), totalsX + totalsW - 3, y + 5.5, { align: 'right' });
    y += 12;

    if (!isProforma && invoice.status === 'PAID') {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...SOFT);
      doc.text('Paid', totalsX + 3, y);
      doc.setTextColor(...INK);
      doc.text(invoiceMoney(invoice.amountPaid ?? invoice.totalAmount, currency), totalsX + totalsW - 3, y, {
        align: 'right',
      });
      y += 5;
      if (invoice.paymentMethod) {
        doc.setTextColor(...SOFT);
        doc.text(`Method: ${invoice.paymentMethod}`, totalsX + 3, y);
        y += 5;
      }
    }

    // ── Notes & terms ──
    y += 4;
    const notes = invoice.notes?.trim();
    const terms = invoice.terms?.trim();
    if (notes || terms) {
      ensureSpace(30);
      doc.setDrawColor(...LINE);
      doc.line(margin, y, W - margin, y);
      y += 6;
      const blocks: [string, string][] = [];
      if (notes) blocks.push(['Notes', notes]);
      if (terms) blocks.push(['Payment terms', terms]);

      for (const [label, value] of blocks) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(...SOFT);
        doc.text(label.toUpperCase(), margin, y);
        y += 4.5;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...INK);
        const wrapped = doc.splitTextToSize(value, contentW);
        doc.text(wrapped, margin, y);
        y += wrapped.length * 4 + 4;
      }
    }

    // ── Signature ──
    ensureSpace(24);
    y = Math.max(y + 6, H - 42);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SOFT);
    doc.text('Prepared by', margin, y);
    doc.setDrawColor(...LINE);
    doc.line(margin, y + 8, margin + 55, y + 8);
    doc.text('Authorised signature / stamp', margin, y + 12);
    doc.text('Thank you for your business.', W - margin, y + 8, { align: 'right' });

    return doc;
  });
}

/** Generate and download an invoice / proforma PDF. */
export async function generateInvoicePDF(invoice: InvoiceDocument) {
  const doc = await buildInvoiceDoc(invoice);
  doc.save(`${invoice.type === 'PROFORMA' ? 'proforma' : 'invoice'}-${invoice.number}.pdf`);
}

/** Open the invoice PDF in a new tab for printing. Returns the blob URL. */
export async function printInvoicePDF(invoice: InvoiceDocument) {
  const doc = await buildInvoiceDoc(invoice);
  const url = String(doc.output('bloburl'));
  window.open(url, '_blank');
  return url;
}

// ─────────────────────────────────────────────────────────────────────────────
// BUSINESS CLOSING / INTELLIGENCE REPORT (light paper, made for printing)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A4 business closing. Printed on white paper rather than the app's dark theme,
 * because this document is meant to be signed, filed and read away from a screen.
 */
export async function generateIntelligencePDF(report: IntelligenceReport): Promise<void> {
  const doc = await buildClosingDoc(report);
  const slug = report.period.shortLabel.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  doc.save(`business-closing-${slug}.pdf`);
}

/** Open the closing report in a new tab, ready for the printer. */
export async function printIntelligence(report: IntelligenceReport): Promise<void> {
  const doc = await buildClosingDoc(report);
  window.open(String(doc.output('bloburl')), '_blank');
}

const PAPER = {
  ink: [23, 32, 51] as [number, number, number],
  soft: [104, 116, 139] as [number, number, number],
  line: [222, 228, 238] as [number, number, number],
  wash: [244, 247, 252] as [number, number, number],
  brand: [37, 99, 235] as [number, number, number],
  good: [5, 150, 105] as [number, number, number],
  warn: [217, 119, 6] as [number, number, number],
  bad: [220, 38, 38] as [number, number, number],
};

const severityColor = (severity: FocusItem['severity']) =>
  severity === 'critical' ? PAPER.bad : severity === 'warning' ? PAPER.warn : severity === 'opportunity' ? PAPER.brand : PAPER.good;

const severityWord = (severity: FocusItem['severity']) =>
  severity === 'critical' ? 'ACT NOW' : severity === 'warning' ? 'WATCH' : severity === 'opportunity' ? 'OPPORTUNITY' : 'GOOD';

async function buildClosingDoc(report: IntelligenceReport): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 16;
  const logo = await getLogoDataUrl();
  const cur = report.currency;
  const cash = (v: number) => `${v < 0 ? '-' : ''}${cur} ${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

  let y = 0;

  const paintPage = () => {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, W, H, 'F');
  };

  const footer = () => {
    doc.setDrawColor(...PAPER.line);
    doc.setLineWidth(0.3);
    doc.line(M, H - 14, W - M, H - 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...PAPER.soft);
    doc.text(`Midrock Hardware — business closing, generated ${new Date(report.generatedAt).toLocaleString()}`, M, H - 8);
    doc.text(`Page ${doc.getCurrentPageInfo().pageNumber}`, W - M, H - 8, { align: 'right' });
  };

  const newPage = (heading?: string) => {
    footer();
    doc.addPage();
    paintPage();
    y = M;
    if (heading) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(...PAPER.ink);
      doc.text(heading, M, y + 4);
      y += 10;
    }
  };

  const room = (needed: number) => {
    if (y + needed > H - 20) newPage();
  };

  const sectionTitle = (title: string) => {
    room(14);
    doc.setFillColor(...PAPER.brand);
    doc.rect(M, y, 2.2, 5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...PAPER.ink);
    doc.text(title, M + 5, y + 4);
    y += 9;
  };

  // ── header band ──
  paintPage();
  doc.setFillColor(...PAPER.ink);
  doc.rect(0, 0, W, 34, 'F');
  if (logo) {
    try { doc.addImage(logo, 'JPEG', M, 8, 17, 17); } catch { /* logo is optional */ }
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Midrock Hardware', logo ? M + 22 : M, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(170, 182, 203);
  doc.text('Inventory & Supply — Arusha, Tanzania', logo ? M + 22 : M, 22);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(report.period.isDay ? 'Daily closing report' : 'Period closing report', W - M, 14, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(170, 182, 203);
  doc.text(report.period.label, W - M, 20, { align: 'right' });
  doc.text(`${report.period.days} day${report.period.days === 1 ? '' : 's'} · compared with ${report.comparison.label}`, W - M, 25, { align: 'right' });

  y = 42;

  // ── verdict callout ──
  const verdictColor =
    report.closing.status === 'profitable' ? PAPER.good : report.closing.status === 'break_even' ? PAPER.warn : PAPER.bad;
  doc.setFillColor(...PAPER.wash);
  doc.roundedRect(M, y, W - M * 2, 26, 2, 2, 'F');
  doc.setFillColor(...verdictColor);
  doc.rect(M, y, 2.2, 26, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...PAPER.ink);
  const headline = doc.splitTextToSize(report.closing.headline, W - M * 2 - 14);
  doc.text(headline, M + 7, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...PAPER.soft);
  const detail = doc.splitTextToSize(report.closing.detail, W - M * 2 - 14);
  doc.text(detail.slice(0, 3), M + 7, y + 14);
  y += 32;

  // ── KPI table ──
  sectionTitle('The numbers');
  const kpiRows: [string, string, string][] = [
    ['Revenue (sales)', cash(report.current.revenue), pctText(report.deltas.revenue.pct)],
    ['Cost of goods sold', cash(report.current.costOfGoods), ''],
    ['Gross profit', `${cash(report.current.grossProfit)}  (${report.current.grossMarginPct}%)`, pctText(report.deltas.grossProfit.pct)],
    ['Stock purchases', cash(report.current.purchases), ''],
    ['Cash movement (sales − purchases)', cash(report.current.netCashMovement), pctText(report.deltas.netCashMovement.pct)],
    ['Sales / units sold', `${report.current.salesCount} sales · ${report.current.unitsSold} units`, pctText(report.deltas.unitsSold.pct)],
    ['Average sale', cash(report.current.averageSale), pctText(report.deltas.averageSale.pct)],
    ['Stock value on hand', `${cash(report.inventory.stockValue)} · ${report.inventory.unitsOnHand.toLocaleString()} units`, ''],
    ['Stock losses (write-offs)', `${cash(report.losses.value)} · ${report.losses.quantity} units`, ''],
    ['Outstanding from customers', `${cash(report.receivables.outstanding)} (${cash(report.receivables.overdue)} overdue)`, ''],
  ];

  doc.setFontSize(8);
  for (let i = 0; i < kpiRows.length; i++) {
    room(8);
    if (i % 2 === 0) {
      doc.setFillColor(...PAPER.wash);
      doc.rect(M, y - 4.5, W - M * 2, 7, 'F');
    }
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...PAPER.soft);
    doc.text(kpiRows[i][0], M + 2, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...PAPER.ink);
    doc.text(kpiRows[i][1], W - M - 22, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...PAPER.soft);
    doc.text(kpiRows[i][2], W - M - 2, y, { align: 'right' });
    y += 7;
  }
  y += 4;

  // ── focus list ──
  sectionTitle('What to focus on');
  if (report.focus.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(...PAPER.soft);
    doc.text('Nothing requires attention in this period.', M + 2, y + 3);
    y += 10;
  } else {
    for (const item of report.focus) {
      const body = doc.splitTextToSize(item.detail, W - M * 2 - 34);
      const blockH = 9 + body.length * 3.6;
      room(blockH + 4);
      doc.setFillColor(...severityColor(item.severity));
      doc.roundedRect(M, y, 20, 5, 1, 1, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.8);
      doc.setTextColor(255, 255, 255);
      doc.text(severityWord(item.severity), M + 10, y + 3.4, { align: 'center' });

      doc.setFontSize(9);
      doc.setTextColor(...PAPER.ink);
      const title = doc.splitTextToSize(item.title, W - M * 2 - 34);
      doc.text(title, M + 23, y + 4);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(...PAPER.soft);
      doc.text(body, M + 23, y + 8.5);

      if (item.metric) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(...PAPER.ink);
        doc.text(item.metric, W - M, y + 4, { align: 'right' });
      }
      y += blockH + 2;
    }
  }
  y += 2;

  // ── product movement ──
  if (report.products.top.length || report.products.deadStock.length) {
    sectionTitle('Product movement');
    const halfW = (W - M * 2 - 6) / 2;
    const leftY = y;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...PAPER.ink);
    doc.text('Best sellers', M, y);
    doc.text('Not moving', M + halfW + 6, y);
    y += 4;

    const rows = Math.max(report.products.top.length, report.products.deadStock.length);
    for (let i = 0; i < rows; i++) {
      room(6);
      const top = report.products.top[i];
      const dead = report.products.deadStock[i];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      if (top) {
        doc.setTextColor(...PAPER.ink);
        doc.text(doc.splitTextToSize(top.name, halfW - 26)[0] ?? '', M, y);
        doc.setTextColor(...PAPER.soft);
        doc.text(`${top.quantity} · ${cash(top.revenue)}`, M + halfW, y, { align: 'right' });
      }
      if (dead) {
        doc.setTextColor(...PAPER.ink);
        doc.text(doc.splitTextToSize(dead.name, halfW - 32)[0] ?? '', M + halfW + 6, y);
        doc.setTextColor(...PAPER.soft);
        doc.text(`${dead.quantity} in stock · ${cash(dead.stockValue)}`, W - M, y, { align: 'right' });
      }
      y += 5.4;
    }
    y = Math.max(y, leftY + 6) + 3;
  }

  // ── transaction detail (who sold what, when) ──
  if (report.staffActivity.length) {
    sectionTitle('Sales by staff');
    for (const staff of report.staffActivity) {
      room(6);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...PAPER.ink);
      doc.text(staff.name, M + 2, y);
      doc.setTextColor(...PAPER.soft);
      doc.text(`${staff.sales} sales`, W - M - 40, y, { align: 'right' });
      doc.text(cash(staff.revenue), W - M - 2, y, { align: 'right' });
      y += 5.5;
    }
    y += 2;
  }

  // ── sign-off ──
  room(30);
  doc.setDrawColor(...PAPER.line);
  doc.setLineWidth(0.3);
  doc.line(M, y + 6, M + 60, y + 6);
  doc.line(W - M - 60, y + 6, W - M, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...PAPER.soft);
  doc.text('Prepared by', M, y + 10);
  doc.text('Approved by', W - M - 60, y + 10);

  footer();
  return doc;
}

function pctText(pct: number | null): string {
  if (pct === null) return '—';
  return `${pct > 0 ? '+' : ''}${pct}%`;
}
