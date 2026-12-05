import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { formatCurrency } from '@/lib/utils';

type LabelProduct = {
  name: string;
  sku: string;
  barcode: string;
  price: number | string;
  currency?: string;
  unit?: string;
};

type Props = {
  product: LabelProduct;
  copies?: number;
};

/** Printable shelf/label card. Styled black on white for thermal printers. */
export default function BarcodeLabel({ product, copies = 1 }: Props) {
  const refs = useRef<(SVGSVGElement | null)[]>([]);

  useEffect(() => {
    refs.current.forEach((svg) => {
      if (!svg || !product.barcode) return;
      const draw = (format: string) =>
        JsBarcode(svg, product.barcode, {
          format,
          displayValue: true,
          height: 42,
          width: 1.7,
          fontSize: 14,
          margin: 4,
          lineColor: '#000000',
          background: '#ffffff',
        });

      try {
        draw(/^\d{13}$/.test(product.barcode) ? 'EAN13' : /^\d{8}$/.test(product.barcode) ? 'EAN8' : 'CODE128');
      } catch {
        // An externally assigned code may look like EAN-13 but have a bad
        // checksum; CODE128 can encode any value.
        draw('CODE128');
      }
    });
  }, [product.barcode, copies]);

  return (
    <div className="barcode-print-area flex flex-wrap justify-center gap-3">
      {Array.from({ length: Math.max(1, copies) }).map((_, index) => (
        <div
          key={index}
          className="w-[260px] rounded-lg border border-black/15 bg-white p-3 text-center text-black"
        >
          <p className="truncate text-xs font-bold uppercase tracking-wide">{product.name}</p>
          <p className="mt-0.5 text-[10px] text-black/60">
            {product.sku} · {formatCurrency(product.price)}
            {product.unit ? ` / ${product.unit}` : ''}
          </p>
          <svg
            ref={(element) => {
              refs.current[index] = element;
            }}
            className="mx-auto mt-2 max-w-full"
          />
          <p className="mt-1 font-mono text-[11px] tracking-[0.18em] text-black/70">{product.barcode}</p>
        </div>
      ))}
    </div>
  );
}
