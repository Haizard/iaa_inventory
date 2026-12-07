import { describe, expect, it } from 'vitest';
import {
  barcodeForSku,
  ean13CheckDigit,
  isInternalBarcode,
  isValidEan13,
  normalizeBarcode,
} from './barcode';

describe('ean13CheckDigit', () => {
  it('computes the documented check digit', () => {
    // 400638133393 -> 1 (classic EAN-13 example)
    expect(ean13CheckDigit('400638133393')).toBe('1');
  });

  it('rejects bases that are not 12 digits', () => {
    expect(() => ean13CheckDigit('123')).toThrow();
  });
});

describe('isValidEan13', () => {
  it('accepts a valid code and rejects a broken one', () => {
    expect(isValidEan13('4006381333931')).toBe(true);
    expect(isValidEan13('4006381333932')).toBe(false);
    expect(isValidEan13('400638133393')).toBe(false);
  });
});

describe('barcodeForSku', () => {
  it('is deterministic for the same SKU', () => {
    expect(barcodeForSku('HAMMER-01')).toBe(barcodeForSku('HAMMER-01'));
    expect(barcodeForSku('HAMMER-01')).not.toBe(barcodeForSku('HAMMER-02'));
  });

  it('produces valid internal EAN-13 codes', () => {
    const code = barcodeForSku('DRILL-900');
    expect(code).toHaveLength(13);
    expect(isValidEan13(code)).toBe(true);
    expect(isInternalBarcode(code)).toBe(true);
  });
});

describe('normalizeBarcode', () => {
  it('strips scanner whitespace and newlines', () => {
    expect(normalizeBarcode(' 4006381333931\n')).toBe('4006381333931');
  });

  it('returns null for empty and non-string values', () => {
    expect(normalizeBarcode('   ')).toBeNull();
    expect(normalizeBarcode(undefined)).toBeNull();
    expect(normalizeBarcode(123 as unknown as string)).toBeNull();
  });

  it('caps very long input', () => {
    expect(normalizeBarcode('9'.repeat(100))).toHaveLength(64);
  });
});
