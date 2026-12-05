import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft, ArrowRight, Barcode, CalendarBlank, Camera, CheckCircle,
  Package, Phone, Tag, Warehouse,
} from '@phosphor-icons/react';
import BarcodeScanner from '@/components/BarcodeScanner';
import ProductCard, { ProductVisual } from '@/site/components/ProductCard';
import {
  formatPrice, getProductByBarcode, getProducts, STOCK_LABEL, STOCK_STYLES,
} from '@/site/lib/store';

export default function BarcodeLookupPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const [manual, setManual] = useState('');
  const [scanOpen, setScanOpen] = useState(false);

  const productQuery = useQuery({
    queryKey: ['public-barcode', code],
    queryFn: () => getProductByBarcode(code),
    enabled: Boolean(code),
    retry: 0,
  });

  const product = productQuery.data;

  const relatedQuery = useQuery({
    queryKey: ['public-barcode-related', product?.category?.id],
    queryFn: () => getProducts({ categoryId: product?.category?.id, limit: 5 }),
    enabled: Boolean(product?.category?.id),
  });
  const related = (relatedQuery.data ?? []).filter((item) => item.id !== product?.id).slice(0, 4);

  const goToCode = (value: string) => {
    const clean = value.trim();
    if (clean) navigate(`/scan/${encodeURIComponent(clean)}`);
  };

  const specs = product
    ? [
        { label: 'Barcode', value: product.barcode ?? '—', icon: Barcode },
        { label: 'SKU', value: product.sku, icon: Tag },
        { label: 'Sold per', value: product.unit, icon: Warehouse },
        { label: 'Category', value: product.category?.name ?? '—', icon: Package },
        { label: 'Brand', value: product.brand?.name ?? '—', icon: Tag },
        { label: 'Batch', value: product.batchNumber ?? '—', icon: Package },
        { label: 'Expiry', value: product.expiryDate ? new Date(product.expiryDate).toLocaleDateString('en-GB') : '—', icon: CalendarBlank },
      ]
    : [];

  return (
    <div className="site-container py-12">
      <div className="mx-auto max-w-3xl text-center">
        <p className="site-eyebrow">Barcode lookup</p>
        <h1 className="site-title mt-3 text-3xl sm:text-4xl">Scan any product. Get the facts.</h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          Point your camera at a product barcode — or type the code — to see the product
          details and how many are left in stock. No staff login required.
        </p>

        <div className="mx-auto mt-7 flex max-w-xl flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => setScanOpen(true)}
            className="btn-brand inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white"
          >
            <Camera size={18} weight="bold" /> Open camera scanner
          </button>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              goToCode(manual);
            }}
            className="flex flex-1 gap-2"
          >
            <div className="relative flex-1">
              <Barcode size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30" />
              <input
                value={manual}
                onChange={(event) => setManual(event.target.value)}
                placeholder="Enter barcode or SKU"
                className="h-11 w-full rounded-xl border border-white/12 bg-white/5 pl-10 pr-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-blue-400/60"
              />
            </div>
            <button
              type="submit"
              className="h-11 rounded-xl border border-white/12 bg-white/8 px-4 text-sm font-semibold text-white/75 hover:bg-white/14"
            >
              Find
            </button>
          </form>
        </div>
      </div>

      {code && (
        <div className="mx-auto mt-10 max-w-4xl">
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-xs text-white/40">
              {productQuery.isFetching ? 'Looking up…' : `Result for ${code}`}
            </p>
            <Link to="/scan" className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-light hover:text-white">
              <ArrowLeft size={14} weight="bold" /> Scan another
            </Link>
          </div>

          {productQuery.isLoading && (
            <div className="site-card grid gap-6 p-6 sm:grid-cols-2">
              <div className="h-64 animate-pulse rounded-xl bg-white/5" />
              <div className="space-y-4">
                <div className="h-5 w-2/3 animate-pulse rounded bg-white/10" />
                <div className="h-10 w-1/2 animate-pulse rounded bg-white/10" />
                <div className="h-4 w-full animate-pulse rounded bg-white/10" />
              </div>
            </div>
          )}

          {productQuery.isError && (
            <div className="site-card p-10 text-center">
              <Barcode size={40} className="mx-auto text-white/20" />
              <h2 className="mt-4 text-lg font-bold text-white">Product not found</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm text-white/45">
                {(productQuery.error as any)?.response?.data?.message ||
                  'That barcode is not in our catalogue. Check the digits or try the camera scanner.'}
              </p>
              <button
                type="button"
                onClick={() => setScanOpen(true)}
                className="btn-brand mt-6 inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white"
              >
                <Camera size={16} weight="bold" /> Try scanning again
              </button>
            </div>
          )}

          {product && (
            <>
              <div className="site-card overflow-hidden p-6">
                <div className="grid gap-8 sm:grid-cols-[0.9fr_1.1fr]">
                  <div>
                    {product.imageUrl ? (
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="aspect-[4/3] w-full rounded-xl object-cover"
                      />
                    ) : (
                      <ProductVisual product={product} className="aspect-[4/3] w-full rounded-xl" />
                    )}
                  </div>

                  <div>
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-full border border-brand/30 bg-brand/12 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-brand-light">
                        {product.category?.name ?? 'Catalogue'}
                      </span>
                      <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] ${STOCK_STYLES[product.stockStatus]}`}>
                        {STOCK_LABEL[product.stockStatus]}
                      </span>
                    </div>

                    <h2 className="site-title mt-4 text-2xl">{product.name}</h2>
                    {product.shortDescription && (
                      <p className="mt-2 text-sm text-white/50">{product.shortDescription}</p>
                    )}

                    <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-2 border-y border-white/8 py-4">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/30">Selling price</p>
                        <p className="mt-1 text-3xl font-extrabold tracking-tight text-white">
                          {formatPrice(product.price, product.currency)}
                        </p>
                      </div>
                      <p className="pb-1 text-xs text-white/35">per {product.unit}</p>
                    </div>

                    <div className="mt-5 flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-4">
                      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
                        <Package size={20} weight="bold" />
                      </span>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/35">Quantity available</p>
                        <p className="text-xl font-extrabold text-white">
                          {product.quantityAvailable} <span className="text-sm font-medium text-white/45">{product.unit}</span>
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-3">
                      <Link
                        to={`/contact?product=${encodeURIComponent(product.name)}`}
                        className="btn-brand inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white"
                      >
                        Request a quote <ArrowRight size={16} weight="bold" />
                      </Link>
                      <a
                        href="tel:+255712000000"
                        className="btn-ghost-site inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white/85"
                      >
                        <Phone size={16} weight="bold" /> Call sales
                      </a>
                    </div>
                  </div>
                </div>

                <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {specs.map((spec) => (
                    <div key={spec.label} className="flex items-center gap-3 rounded-xl border border-white/8 bg-white/4 p-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5 text-brand-light">
                        <spec.icon size={16} weight="bold" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/30">{spec.label}</p>
                        <p className="truncate text-sm font-semibold text-white/80">{spec.value}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {product.description && (
                  <div className="mt-8 border-t border-white/8 pt-6">
                    <h3 className="text-sm font-semibold text-white">Product details</h3>
                    <p className="mt-3 text-sm leading-relaxed text-white/50">{product.description}</p>
                  </div>
                )}

                <p className="mt-6 flex items-center gap-2 text-xs text-white/35">
                  <CheckCircle size={15} className="text-emerald-400" /> Live stock information from the inventory system.
                </p>
              </div>

              {related.length > 0 && (
                <section className="mt-12">
                  <h2 className="site-title text-xl">More from {product.category?.name ?? 'our catalogue'}</h2>
                  <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {related.map((item) => <ProductCard key={item.id} product={item} />)}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}

      {scanOpen && (
        <BarcodeScanner
          title="Scan a product"
          onDetected={(scanned) => {
            setScanOpen(false);
            goToCode(scanned);
          }}
          onClose={() => setScanOpen(false)}
        />
      )}
    </div>
  );
}
