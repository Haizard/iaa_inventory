import { Link } from 'react-router-dom';
import { ArrowRight, Star, ShoppingBag } from '@phosphor-icons/react';
import { formatPrice, STOCK_LABEL, STOCK_STYLES, type PublicProduct } from '@/site/lib/store';
import { productImageUrl } from '@/site/lib/product-images';
import { useCartStore } from '@/site/lib/cart';

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function ProductVisual({ product, className = '' }: { product: PublicProduct; className?: string }) {
  const image = productImageUrl(product);
  const hash = hashString(product.name);
  const hue = 222 + (hash % 28);
  const accent = `hsl(${hue} 95% 62%)`;
  const initials = product.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('');

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{
        background: `radial-gradient(120% 120% at 20% 0%, hsl(${hue} 90% 26% / 0.85) 0%, transparent 55%), radial-gradient(90% 90% at 90% 100%, hsl(${hue + 18} 90% 22% / 0.7) 0%, transparent 60%), #070c18`,
      }}
    >
      {image ? (
        <>
          <img
            src={image}
            alt={product.name}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
        </>
      ) : (
        <>
          <div
            className="absolute inset-0 opacity-[0.14]"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)',
              backgroundSize: '34px 34px',
              maskImage: 'radial-gradient(ellipse 70% 70% at 50% 50%, black 10%, transparent 75%)',
              WebkitMaskImage: 'radial-gradient(ellipse 70% 70% at 50% 50%, black 10%, transparent 75%)',
            }}
          />
          <div
            className="absolute -right-10 -top-12 h-40 w-40 rounded-full blur-3xl"
            style={{ background: accent, opacity: 0.28 }}
          />
          <div className="absolute inset-0 flex items-center justify-center">
            <span
              className="select-none text-[74px] font-black leading-none tracking-tighter"
              style={{
                color: 'transparent',
                WebkitTextStroke: `1.5px ${accent}`,
                opacity: 0.75,
              }}
            >
              {initials}
            </span>
          </div>
        </>
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-4">
        <span className="rounded-md border border-white/15 bg-black/40 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/60 backdrop-blur">
          {product.sku}
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">
          {product.brand?.name ?? product.category?.name ?? 'Midrock'}
        </span>
      </div>
    </div>
  );
}

export default function ProductCard({ product }: { product: PublicProduct }) {
  const add = useCartStore((state) => state.add);
  const inStock = product.stockStatus !== 'out_of_stock';

  const addToCart = () => {
    add({
      productId: product.id,
      name: product.name,
      sku: product.sku,
      unit: product.unit,
      price: product.price,
      currency: product.currency,
      imageUrl: product.imageUrl ?? null,
      maxQuantity: Math.max(product.quantityAvailable, 1),
    });
  };

  return (
    <div className="site-card site-card-hover group flex flex-col overflow-hidden">
      <Link to={`/products/${product.id}`} className="flex flex-1 flex-col">
        <div className="relative">
          <ProductVisual product={product} className="aspect-[4/3] w-full" />
          {product.featured && (
            <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full border border-amber-300/30 bg-amber-400/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-amber-200 backdrop-blur">
              <Star size={11} weight="fill" /> Featured
            </span>
          )}
          <span
            className={`absolute right-3 top-3 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] backdrop-blur ${STOCK_STYLES[product.stockStatus]}`}
          >
            {STOCK_LABEL[product.stockStatus]}
          </span>
        </div>

        <div className="flex flex-1 flex-col p-5 pb-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-light/80">
            {product.category?.name ?? 'Uncategorised'}
          </p>
          <h3 className="mt-2 text-base font-semibold leading-snug text-white transition-colors group-hover:text-brand-light">
            {product.name}
          </h3>
          {product.shortDescription && (
            <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-white/45">
              {product.shortDescription}
            </p>
          )}
        </div>
      </Link>

      <div className="flex items-end justify-between gap-3 border-t border-white/8 px-5 pb-5 pt-4">
        <div>
          <p className="text-lg font-bold text-white">{formatPrice(product.price, product.currency)}</p>
          <p className="text-[11px] text-white/35">per {product.unit}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={addToCart}
            disabled={!inStock}
            aria-label={`Add ${product.name} to cart`}
            className="flex h-9 items-center gap-1.5 rounded-full border border-white/12 bg-white/5 px-3 text-xs font-semibold text-white/70 transition-all hover:border-brand/60 hover:bg-brand/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ShoppingBag size={15} weight="bold" /> Add
          </button>
          <Link
            to={`/products/${product.id}`}
            aria-label={`View ${product.name}`}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/5 text-white/50 transition-all hover:border-brand/60 hover:bg-brand/20 hover:text-white"
          >
            <ArrowRight size={16} weight="bold" />
          </Link>
        </div>
      </div>
    </div>
  );
}
