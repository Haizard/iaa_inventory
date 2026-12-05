/**
 * Barcode helpers.
 *
 * Internal barcodes are valid EAN-13 values using the `200` prefix, which is
 * reserved for in-store / internal use. Products may also carry an externally
 * assigned barcode (EAN, UPC, Code 128, etc.), so lookups accept any
 * alphanumeric value and only the *generated* codes are guaranteed EAN-13.
 */

const INTERNAL_PREFIX = '200';

export function ean13CheckDigit(base12: string): string {
  if (!/^\d{12}$/.test(base12)) {
    throw new Error('EAN-13 check digit requires a 12 digit base');
  }

  let sum = 0;
  for (let i = 0; i < base12.length; i += 1) {
    const digit = Number(base12[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }

  return String((10 - (sum % 10)) % 10);
}

export function isValidEan13(value: string): boolean {
  return /^\d{13}$/.test(value) && ean13CheckDigit(value.slice(0, 12)) === value[12];
}

/** Build a random, valid internal EAN-13 barcode. */
export function generateEan13(): string {
  const body = String(Math.floor(Math.random() * 1_000_000_000)).padStart(9, '0');
  const base = `${INTERNAL_PREFIX}${body}`;
  return `${base}${ean13CheckDigit(base)}`;
}

/**
 * Deterministic barcode for a SKU so seed data keeps the same label across
 * reseeds. `attempt` lets callers resolve the rare hash collision.
 */
export function barcodeForSku(sku: string, attempt = 0): string {
  const input = `${sku}::${attempt}`;
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  const body = String(hash % 1_000_000_000).padStart(9, '0');
  const base = `${INTERNAL_PREFIX}${body}`;
  return `${base}${ean13CheckDigit(base)}`;
}

/**
 * Clean a scanned/typed barcode. Returns null for empty values. Barcodes from
 * scanners are often wrapped with whitespace or a trailing newline.
 */
export function normalizeBarcode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/\s+/g, '').trim();
  if (!cleaned) return null;
  return cleaned.slice(0, 64);
}

/** True when the value looks like a generated internal EAN-13. */
export function isInternalBarcode(value: string): boolean {
  return value.startsWith(INTERNAL_PREFIX) && isValidEan13(value);
}
