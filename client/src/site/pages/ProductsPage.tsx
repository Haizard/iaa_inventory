import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MagnifyingGlass, SlidersHorizontal, X } from '@phosphor-icons/react';
import HeroScene from '@/site/components/HeroScene';
import ProductCard from '@/site/components/ProductCard';
import { getCategories, getProducts } from '@/site/lib/store';

type SortKey = 'featured' | 'price-asc' | 'price-desc' | 'name';

const SORT_LABELS: Record<SortKey, string> = {
  featured: 'Featured first',
  'price-asc': 'Price: low to high',
  'price-desc': 'Price: high to low',
  name: 'Name: A–Z',
};

export default function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryName = searchParams.get('category') ?? '';
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sort, setSort] = useState<SortKey>('featured');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const categoriesQuery = useQuery({ queryKey: ['public-categories'], queryFn: getCategories });
  const categories = categoriesQuery.data ?? [];

  const activeCategory = categories.find(
    (category) => category.name.toLowerCase() === categoryName.toLowerCase()
  );

  const productsQuery = useQuery({
    queryKey: ['public-products', debouncedSearch, activeCategory?.id ?? 'all'],
    queryFn: () =>
      getProducts({
        search: debouncedSearch || undefined,
        categoryId: activeCategory?.id,
      }),
  });

  const products = useMemo(() => {
    const list = [...(productsQuery.data ?? [])];
    switch (sort) {
      case 'price-asc':
        return list.sort((a, b) => a.price - b.price);
      case 'price-desc':
        return list.sort((a, b) => b.price - a.price);
      case 'name':
        return list.sort((a, b) => a.name.localeCompare(b.name));
      default:
        return list;
    }
  }, [productsQuery.data, sort]);

  const setCategory = (name: string) => {
    const next = new URLSearchParams(searchParams);
    if (name) next.set('category', name);
    else next.delete('category');
    setSearchParams(next, { replace: true });
  };

  const clearFilters = () => {
    setSearch('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const hasFilters = Boolean(search) || Boolean(categoryName);

  return (
    <div>
      {/* Header */}
      <section className="relative overflow-hidden border-b border-white/8">
        <div className="site-grid-bg pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[52%] [mask-image:linear-gradient(to_right,transparent,black_22%)] lg:block">
          <HeroScene variant="panel" className="opacity-60" />
        </div>
        <div className="site-container relative py-16 sm:py-20">
          <nav className="flex items-center gap-2 text-[11px] font-medium text-white/35">
            <Link to="/" className="hover:text-white">Home</Link>
            <span>/</span>
            <span className="text-white/65">Products</span>
          </nav>
          <p className="site-eyebrow mt-6">Catalogue</p>
          <h1 className="site-title mt-3 text-4xl sm:text-5xl">
            {activeCategory ? activeCategory.name : 'Every product, live from the warehouse.'}
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-white/50 sm:text-base">
            {activeCategory?.description ??
              'Building materials, tools, plumbing, electrical and safety supplies — availability and pricing update with our inventory.'}
          </p>
        </div>
      </section>

      {/* Filters */}
      <section className="site-container py-10">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <MagnifyingGlass
                size={17}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search products, SKUs or brands…"
                aria-label="Search products"
                className="input-glass h-11 w-full rounded-xl pl-10 pr-10 text-sm"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/35 hover:text-white"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <label className="flex h-11 items-center gap-2 rounded-xl border border-white/12 bg-white/5 px-3 text-xs text-white/50">
              <SlidersHorizontal size={15} />
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as SortKey)}
                className="bg-transparent text-xs text-white/80 outline-none"
              >
                {Object.entries(SORT_LABELS).map(([value, label]) => (
                  <option key={value} value={value} className="bg-[#0b1120] text-white">
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="site-scroll-x -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            <button
              type="button"
              onClick={() => setCategory('')}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                categoryName === ''
                  ? 'border-brand/60 bg-brand/20 text-white'
                  : 'border-white/10 bg-white/4 text-white/50 hover:border-white/25 hover:text-white'
              }`}
            >
              All products
            </button>
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => setCategory(category.name)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  categoryName.toLowerCase() === category.name.toLowerCase()
                    ? 'border-brand/60 bg-brand/20 text-white'
                    : 'border-white/10 bg-white/4 text-white/50 hover:border-white/25 hover:text-white'
                }`}
              >
                {category.name}
                <span className="ml-1.5 text-white/30">{category.productCount}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between text-xs text-white/35">
            <p>
              {productsQuery.isLoading
                ? 'Loading products…'
                : `${products.length} ${products.length === 1 ? 'product' : 'products'}${
                    hasFilters ? ' matching your filters' : ''
                  }`}
            </p>
            {hasFilters && (
              <button type="button" onClick={clearFilters} className="text-brand-light hover:text-white">
                Clear filters
              </button>
            )}
          </div>
        </div>

        {/* Grid */}
        {productsQuery.isError ? (
          <div className="site-card mt-8 p-10 text-center">
            <p className="text-sm text-white/60">We couldn't load the catalogue right now.</p>
            <button
              type="button"
              onClick={() => productsQuery.refetch()}
              className="btn-brand mt-4 rounded-xl px-4 py-2 text-sm font-semibold text-white"
            >
              Try again
            </button>
          </div>
        ) : productsQuery.isLoading ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="site-card h-80 animate-pulse opacity-40" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="site-card mt-8 flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/40">
              <MagnifyingGlass size={20} />
            </div>
            <h2 className="mt-4 text-base font-semibold text-white">No products found</h2>
            <p className="mt-2 max-w-sm text-sm text-white/45">
              Nothing matches those filters yet. Try a different search term or browse the
              full catalogue.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="btn-ghost-site mt-5 rounded-xl px-4 py-2 text-sm font-semibold text-white/80"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
