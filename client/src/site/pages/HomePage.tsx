import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  ArrowUpRight,
  Buildings,
  ChartLineUp,
  CheckCircle,
  Cube,
  Drop,
  HardHat,
  Lightning,
  Package,
  PaintBrush,
  ShieldCheck,
  Truck,
  Wrench,
} from '@phosphor-icons/react';
import HeroScene from '@/site/components/HeroScene';
import ProductCard from '@/site/components/ProductCard';
import { getCategories, getProducts, getStats, formatPrice, type PublicCategory } from '@/site/lib/store';

const CATEGORY_ICONS: Record<string, typeof Cube> = {
  'Building Materials': Buildings,
  'Tools & Equipment': Wrench,
  Plumbing: Drop,
  Electrical: Lightning,
  'Paint & Finishes': PaintBrush,
  'Safety & PPE': HardHat,
};

const CAPABILITIES = [
  {
    icon: Package,
    title: 'Live stock visibility',
    body: 'Every item on this site is pulled from our live inventory, so availability and pricing stay current.',
  },
  {
    icon: Truck,
    title: 'Site delivery',
    body: 'Bulk orders delivered to project sites across Arusha and the surrounding region.',
  },
  {
    icon: ShieldCheck,
    title: 'Verified suppliers',
    body: 'Sourced from established manufacturers and distributors, with batch traceability on key materials.',
  },
  {
    icon: ChartLineUp,
    title: 'Trade accounts',
    body: 'Contractor pricing, credit terms and consolidated invoicing for repeat trade customers.',
  },
];

const MARQUEE = [
  'Building Materials',
  'Tools & Equipment',
  'Plumbing',
  'Electrical',
  'Paint & Finishes',
  'Safety & PPE',
  'Site Delivery',
  'Trade Accounts',
];

function CategoryCard({ category }: { category: PublicCategory }) {
  const Icon = CATEGORY_ICONS[category.name] ?? Cube;
  return (
    <Link
      to={`/products?category=${encodeURIComponent(category.name)}`}
      className="site-card site-card-hover group flex flex-col p-5"
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-brand/30 bg-brand/12 text-brand-light">
        <Icon size={21} weight="bold" />
      </span>
      <h3 className="mt-4 text-sm font-semibold text-white group-hover:text-brand-light">
        {category.name}
      </h3>
      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/40">
        {category.description ?? 'Browse the range'}
      </p>
      <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/30">
        {category.productCount} {category.productCount === 1 ? 'item' : 'items'}
      </p>
    </Link>
  );
}

export default function HomePage() {
  const statsQuery = useQuery({ queryKey: ['public-stats'], queryFn: getStats });
  const categoriesQuery = useQuery({ queryKey: ['public-categories'], queryFn: getCategories });
  const featuredQuery = useQuery({
    queryKey: ['public-products', 'featured'],
    queryFn: () => getProducts({ featured: true, limit: 4 }),
  });

  const stats = statsQuery.data;
  const categories = categoriesQuery.data ?? [];
  const featured = featuredQuery.data ?? [];

  return (
    <div>
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden">
        <div className="site-grid-bg pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-full [mask-image:linear-gradient(to_right,transparent_0%,black_24%)] lg:w-[58%]">
          <HeroScene className="opacity-40 lg:opacity-100" />
        </div>

        <div className="site-container relative flex min-h-[86vh] flex-col justify-center py-24">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-white/60 backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Arusha · Tanzania
            </span>

            <h1 className="site-title mt-6 text-4xl sm:text-5xl lg:text-6xl">
              Industrial hardware,
              <br />
              <span className="text-brand-gradient">under one roof.</span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-white/55 sm:text-lg">
              Midrock Hardware supplies cement, steel, tools, plumbing and electrical
              materials to contractors and households — backed by real-time inventory
              and dependable site delivery.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link
                to="/products"
                className="btn-brand inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white"
              >
                Browse the catalogue
                <ArrowRight size={17} weight="bold" />
              </Link>
              <Link
                to="/contact"
                className="btn-ghost-site inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white/85"
              >
                Talk to sales
                <ArrowUpRight size={16} weight="bold" />
              </Link>
            </div>

            <dl className="mt-12 grid max-w-lg grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-4">
              {[
                { label: 'Products', value: stats?.products },
                { label: 'Categories', value: stats?.categories },
                { label: 'Brands', value: stats?.brands },
                { label: 'Suppliers', value: stats?.suppliers },
              ].map((item) => (
                <div key={item.label}>
                  <dt className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/30">
                    {item.label}
                  </dt>
                  <dd className="mt-1 text-2xl font-extrabold tracking-tight text-white">
                    {item.value ?? '—'}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* ── Marquee ──────────────────────────────────────────────────────── */}
      <section className="border-y border-white/8 bg-white/[0.02] py-4">
        <div className="marquee-mask overflow-hidden">
          <div className="animate-marquee flex w-max items-center gap-10 pr-10">
            {[...MARQUEE, ...MARQUEE].map((item, index) => (
              <span
                key={`${item}-${index}`}
                className="flex items-center gap-10 text-[11px] font-bold uppercase tracking-[0.22em] text-white/35"
              >
                {item}
                <span className="h-1 w-1 rounded-full bg-brand-light/50" />
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── Categories ───────────────────────────────────────────────────── */}
      <section className="site-container py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="site-eyebrow">Catalogue</p>
            <h2 className="site-title mt-3 text-3xl sm:text-4xl">Shop by category</h2>
          </div>
          <Link
            to="/products"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-light hover:text-white"
          >
            View all products <ArrowRight size={15} weight="bold" />
          </Link>
        </div>

        <div className="mt-9 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          {categories.map((category) => (
            <CategoryCard key={category.id} category={category} />
          ))}
          {categories.length === 0 && (
            <div className="site-card col-span-full p-10 text-center text-sm text-white/40">
              The catalogue is being updated. Please check back shortly.
            </div>
          )}
        </div>
      </section>

      {/* ── Featured products ────────────────────────────────────────────── */}
      <section className="site-container pb-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="site-eyebrow">In stock now</p>
            <h2 className="site-title mt-3 text-3xl sm:text-4xl">Featured products</h2>
          </div>
          <Link
            to="/products"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-light hover:text-white"
          >
            Full catalogue <ArrowRight size={15} weight="bold" />
          </Link>
        </div>

        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featured.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
          {featuredQuery.isLoading &&
            Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="site-card h-80 animate-pulse opacity-40" />
            ))}
        </div>
      </section>

      {/* ── Capabilities ─────────────────────────────────────────────────── */}
      <section className="border-y border-white/8 bg-white/[0.015] py-20">
        <div className="site-container">
          <div className="max-w-2xl">
            <p className="site-eyebrow">Why Midrock</p>
            <h2 className="site-title mt-3 text-3xl sm:text-4xl">
              A supply partner, not just a shop.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-white/50 sm:text-base">
              We combine a stocked warehouse with the systems to keep projects moving —
              accurate availability, consistent pricing and delivery you can plan around.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CAPABILITIES.map((item) => (
              <div key={item.title} className="site-card p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-brand-light">
                  <item.icon size={19} weight="bold" />
                </span>
                <h3 className="mt-4 text-sm font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-white/45">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 3D panel ─────────────────────────────────────────────────────── */}
      <section className="site-container py-20">
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <div className="relative order-2 h-[320px] overflow-hidden rounded-3xl border border-white/10 bg-[#060a14] lg:order-1">
            <HeroScene variant="panel" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between border-t border-white/8 bg-black/30 px-5 py-3 backdrop-blur">
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">
                Warehouse · Arusha
              </span>
              <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Live
              </span>
            </div>
          </div>

          <div className="order-1 lg:order-2">
            <p className="site-eyebrow">Inventory, connected</p>
            <h2 className="site-title mt-3 text-3xl sm:text-4xl">
              What you see is what we have.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-white/50 sm:text-base">
              Our storefront is wired directly into the warehouse system. Prices, stock
              levels and categories update as goods move in and out — no stale catalogues.
            </p>

            <ul className="mt-7 space-y-3">
              {[
                'Real-time stock status on every product',
                'Transparent pricing in Tanzanian shillings',
                'Bulk quantities and project-scale orders',
                'Order history and trade account support',
              ].map((point) => (
                <li key={point} className="flex items-start gap-3 text-sm text-white/65">
                  <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-brand-light" />
                  {point}
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/products"
                className="btn-brand inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white"
              >
                Explore inventory <ArrowRight size={16} weight="bold" />
              </Link>
              {featured[0] && (
                <span className="text-xs text-white/35">
                  From <span className="font-semibold text-white/70">{formatPrice(featured[0].price)}</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA ──────────────────────────────────────────────────────────── */}
      <section className="site-container pb-8">
        <div className="relative overflow-hidden rounded-3xl border border-brand/25 bg-gradient-to-br from-brand/20 via-brand/8 to-transparent p-8 sm:p-12">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand/30 blur-3xl" />
          <div className="relative flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <h2 className="site-title text-2xl sm:text-3xl">Planning a project?</h2>
              <p className="mt-2 max-w-xl text-sm text-white/55">
                Send us your bill of quantities and we'll confirm availability, pricing and
                delivery in one response.
              </p>
            </div>
            <Link
              to="/contact"
              className="btn-brand inline-flex shrink-0 items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white"
            >
              Request a quote <ArrowUpRight size={16} weight="bold" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
