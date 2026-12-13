'use client';

import { useQuery } from '@tanstack/react-query';
import { Filter, PackageOpen, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { ProductCard, ProductCardItem } from '@/components/products/product-card';
import { ProductCardSkeleton } from '@/components/products/product-skeleton';
import { QuickViewModal } from '@/components/products/quick-view-modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiRequest } from '@/lib/api-client';

interface CatalogResponse {
  items: ProductCardItem[];
  brands: string[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export function CatalogExplorer({
  title,
  subtitle,
  initialQuery = '',
  fixedCategorySlug,
}: {
  title: string;
  subtitle?: string;
  initialQuery?: string;
  fixedCategorySlug?: string;
}) {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState(initialQuery);
  const [brand, setBrand] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minRating, setMinRating] = useState('');
  const [minDiscount, setMinDiscount] = useState('');
  const [inStock, setInStock] = useState(false);
  const [newArrivals, setNewArrivals] = useState(false);
  const [sort, setSort] = useState('newest');
  const [quickView, setQuickView] = useState<ProductCardItem | null>(null);

  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', '12');
  params.set('sort', sort);
  if (q.trim()) params.set('q', q.trim());
  if (fixedCategorySlug) params.set('categorySlug', fixedCategorySlug);
  if (brand) params.set('brand', brand);
  if (minPrice) params.set('minPrice', minPrice);
  if (maxPrice) params.set('maxPrice', maxPrice);
  if (minRating) params.set('minRating', minRating);
  if (minDiscount) params.set('minDiscount', minDiscount);
  if (inStock) params.set('inStock', 'true');
  if (newArrivals) params.set('newArrivals', 'true');

  const { data, isLoading } = useQuery({
    queryKey: ['catalog', params.toString()],
    queryFn: () => apiRequest<CatalogResponse>(`/products?${params.toString()}`),
  });

  const resetFilters = () => {
    setQ('');
    setBrand('');
    setMinPrice('');
    setMaxPrice('');
    setMinRating('');
    setMinDiscount('');
    setInStock(false);
    setNewArrivals(false);
    setSort('newest');
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-border/70 pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-3">
          <label className="text-xs font-medium text-muted-foreground">Sort by</label>
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-input bg-card px-3 text-sm"
          >
            <option value="newest">Newest First</option>
            <option value="popularity">Popularity</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Customer Ratings</option>
          </select>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
        {/* Filters Sidebar */}
        <aside className="space-y-5 rounded-xl border border-border/70 bg-card p-5 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold">
              <Filter className="h-4 w-4" />
              Filters
            </h2>
            <button
              type="button"
              onClick={resetFilters}
              className="flex items-center gap-1 text-xs text-sky-600 hover:underline dark:text-sky-400"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Keyword / SKU / ID</label>
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search..."
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Price Range (₹)</label>
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="number"
                placeholder="Min"
                value={minPrice}
                onChange={(e) => {
                  setMinPrice(e.target.value);
                  setPage(1);
                }}
              />
              <Input
                type="number"
                placeholder="Max"
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Brand</label>
            <select
              value={brand}
              onChange={(e) => {
                setBrand(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
            >
              <option value="">All Brands</option>
              {(data?.brands ?? []).map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Minimum Rating</label>
            <select
              value={minRating}
              onChange={(e) => {
                setMinRating(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
            >
              <option value="">Any Rating</option>
              <option value="4">4★ & above</option>
              <option value="3">3★ & above</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Discount</label>
            <select
              value={minDiscount}
              onChange={(e) => {
                setMinDiscount(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
            >
              <option value="">All Discounts</option>
              <option value="10">10% or more</option>
              <option value="20">20% or more</option>
              <option value="30">30% or more</option>
            </select>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={inStock}
              onChange={(e) => {
                setInStock(e.target.checked);
                setPage(1);
              }}
              className="rounded border-input"
            />
            In stock only
          </label>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={newArrivals}
              onChange={(e) => {
                setNewArrivals(e.target.checked);
                setPage(1);
              }}
              className="rounded border-input"
            />
            New arrivals (last 30 days)
          </label>
        </aside>

        {/* Results Grid */}
        <div>
          {isLoading ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <ProductCardSkeleton key={idx} />
              ))}
            </div>
          ) : (data?.items?.length ?? 0) === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
              <PackageOpen className="h-12 w-12 text-muted-foreground" />
              <h3 className="mt-4 font-display text-lg font-semibold">No matching products found</h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Try clearing some filters or searching with a different keyword, brand, or SKU.
              </p>
              <Button variant="outline" className="mt-5" onClick={resetFilters}>
                Clear all filters
              </Button>
            </div>
          ) : (
            <>
              <div className="mb-4 text-xs text-muted-foreground">
                Showing {data!.items.length} of {data!.meta.total} products
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {data!.items.map((p) => (
                  <ProductCard key={p.id} product={p} onQuickView={setQuickView} />
                ))}
              </div>

              {data!.meta.totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    Page {page} of {data!.meta.totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= data!.meta.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <QuickViewModal product={quickView} onClose={() => setQuickView(null)} />
    </div>
  );
}
