import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Phone,
  Package,
  Tag,
  Warehouse,
  ShoppingBag,
  Minus,
  Plus,
} from '@phosphor-icons/react';
import ProductCard, { ProductVisual } from '@/site/components/ProductCard';
import { formatPrice, getProduct, getProducts, STOCK_LABEL, STOCK_STYLES } from '@/site/lib/store';
import { useCartStore } from '@/site/lib/cart';

export default function ProductDetailPage() {
  const { id = '' } = useParams();
  const [quantity, setQuantity] = useState(1);
  const addToCart = useCartStore((state) => state.add);

  const productQuery = useQuery({
    queryKey: ['public-product', id],
    queryFn: () => getProduct(id),
    retry: 0,
  });

  const product = productQuery.data;

  const relatedQuery = useQuery({
    queryKey: ['public-products', 'related', product?.category?.id],
    queryFn: () => getProducts({ categoryId: product?.category?.id, limit: 5 }),
    enabled: Boolean(product?.category?.id),
  });

  const related = (relatedQuery.data ?? []).filter((item) => item.id !== product?.id).slice(0, 4);

  if (productQuery.isLoading) {
    return (
      <div className="site-container py-20">
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="site-card h-[380px] animate-pulse opacity-40" />
          <div className="space-y-4">
            <div className="h-4 w-32 animate-pulse rounded bg-white/10" />
            <div className="h-10 w-3/4 animate-pulse rounded bg-white/10" />
            <div className="h-4 w-full animate-pulse rounded bg-white/10" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-white/10" />
          </div>
        </div>
      </div>
    );
  }

  if (productQuery.isError || !product) {
    return (
      <div className="site-container py-24 text-center">
        <p className="site-eyebrow">404</p>
        <h1 className="site-title mt-3 text-3xl">Product not available</h1>
        <p className="mx-auto mt-3 max-w-md text-sm text-white/50">
          This item may have been unpublished or removed from the catalogue.
        </p>
        <Link
          to="/products"
          className="btn-brand mt-7 inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white"
        >
          <ArrowLeft size={16} weight="bold" /> Back to catalogue
        </Link>
      </div>
    );
  }

  const quoteHref = `/contact?product=${encodeURIComponent(product.name)}`;
  const specs = [
    { label: 'SKU', value: product.sku, icon: Tag },
    { label: 'Category', value: product.category?.name ?? '—', icon: Package },
    { label: 'Brand', value: product.brand?.name ?? 'Midrock', icon: Tag },
    { label: 'Sold per', value: product.unit, icon: Warehouse },
  ];

  return (
    <div>
      <div className="site-container pt-8">
        <nav className="flex items-center gap-2 text-[11px] font-medium text-white/35">
          <Link to="/" className="hover:text-white">Home</Link>
          <span>/</span>
          <Link to="/products" className="hover:text-white">Products</Link>
          {product.category && (
            <>
              <span>/</span>
              <Link
                to={`/products?category=${encodeURIComponent(product.category.name)}`}
                className="hover:text-white"
              >
                {product.category.name}
              </Link>
            </>
          )}
        </nav>
      </div>

      <section className="site-container py-8">
        <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-12">
          <div>
            <div className="site-card overflow-hidden">
              <ProductVisual product={product} className="aspect-[4/3] w-full" />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              {specs.map((spec) => (
                <div key={spec.label} className="site-card flex items-center gap-3 p-4">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-brand-light">
                    <spec.icon size={16} weight="bold" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/30">
                      {spec.label}
                    </p>
                    <p className="truncate text-sm font-semibold capitalize text-white/80">
                      {spec.value}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-brand/30 bg-brand/12 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-brand-light">
                {product.category?.name ?? 'Catalogue'}
              </span>
              <span
                className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] ${STOCK_STYLES[product.stockStatus]}`}
              >
                {STOCK_LABEL[product.stockStatus]}
              </span>
              {product.featured && (
                <span className="rounded-full border border-amber-300/30 bg-amber-400/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-amber-200">
                  Featured
                </span>
              )}
            </div>

            <h1 className="site-title mt-4 text-3xl sm:text-4xl">{product.name}</h1>

            {product.shortDescription && (
              <p className="mt-3 text-sm leading-relaxed text-white/55 sm:text-base">
                {product.shortDescription}
              </p>
            )}

            <div className="mt-7 flex flex-wrap items-end gap-x-6 gap-y-2 border-y border-white/8 py-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/30">
                  Price
                </p>
                <p className="mt-1 text-3xl font-extrabold tracking-tight text-white">
                  {formatPrice(product.price, product.currency)}
                </p>
              </div>
              <p className="pb-1 text-xs text-white/35">per {product.unit} · VAT inclusive</p>
            </div>

            <div className="mt-6 space-y-3 text-sm text-white/55">
              <p className="flex items-start gap-2.5">
                <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-emerald-400" />
                {product.inStock
                  ? 'Available from the Arusha warehouse.'
                  : 'Currently out of stock — request a lead time.'}
              </p>
              <p className="flex items-start gap-2.5">
                <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-emerald-400" />
                Bulk quantities and contractor pricing available on request.
              </p>
              <p className="flex items-start gap-2.5">
                <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-emerald-400" />
                Delivery across Arusha and surrounding regions.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 rounded-xl border border-white/12 bg-white/5">
                <button
                  type="button"
                  onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                  className="flex h-11 w-10 items-center justify-center text-white/50 transition-colors hover:text-white"
                  aria-label="Decrease quantity"
                >
                  <Minus size={14} weight="bold" />
                </button>
                <span className="min-w-9 text-center text-sm font-bold text-white">{quantity}</span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((value) =>
                      Math.min(value + 1, Math.max(product.quantityAvailable, 1))
                    )
                  }
                  disabled={quantity >= product.quantityAvailable}
                  className="flex h-11 w-10 items-center justify-center text-white/50 transition-colors hover:text-white disabled:opacity-30"
                  aria-label="Increase quantity"
                >
                  <Plus size={14} weight="bold" />
                </button>
              </div>
              <button
                type="button"
                disabled={!product.inStock}
                onClick={() => {
                  addToCart(
                    {
                      productId: product.id,
                      name: product.name,
                      sku: product.sku,
                      unit: product.unit,
                      price: product.price,
                      currency: product.currency,
                      imageUrl: product.imageUrl ?? null,
                      maxQuantity: Math.max(product.quantityAvailable, 1),
                    },
                    quantity
                  );
                }}
                className="btn-brand inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ShoppingBag size={16} weight="bold" />
                {product.inStock ? 'Add to cart' : 'Out of stock'}
              </button>
              <Link
                to={quoteHref}
                className="btn-ghost-site inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white/85"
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

            {product.description && (
              <div className="mt-10">
                <h2 className="text-sm font-semibold text-white">Product details</h2>
                <p className="mt-3 text-sm leading-relaxed text-white/50">{product.description}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="site-container pb-10 pt-12">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="site-eyebrow">More from {product.category?.name}</p>
              <h2 className="site-title mt-3 text-2xl sm:text-3xl">Related products</h2>
            </div>
            <Link
              to={`/products?category=${encodeURIComponent(product.category?.name ?? '')}`}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-light hover:text-white"
            >
              View category <ArrowRight size={15} weight="bold" />
            </Link>
          </div>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
