'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Mail, ShieldCheck, Sparkles, Truck, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { ProductCard, ProductCardItem } from '@/components/products/product-card';
import { ProductCardSkeleton } from '@/components/products/product-skeleton';
import { QuickViewModal } from '@/components/products/quick-view-modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiError } from '@/lib/api-client';

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  imageUrl?: string | null;
  _count?: { products: number };
}

interface BannerItem {
  id: string;
  title: string;
  subtitle?: string | null;
  imageUrl: string;
  linkUrl?: string | null;
  ctaLabel?: string | null;
}

interface HomepageSectionsResponse {
  featured: ProductCardItem[];
  bestSelling: ProductCardItem[];
  latest: ProductCardItem[];
  specialOffers: ProductCardItem[];
  discounted: ProductCardItem[];
  recommended: ProductCardItem[];
  recentlyViewed: ProductCardItem[];
}

function ProductShelf({
  title,
  subtitle,
  href,
  products,
  loading,
  onQuickView,
}: {
  title: string;
  subtitle: string;
  href: string;
  products: ProductCardItem[];
  loading: boolean;
  onQuickView: (p: ProductCardItem) => void;
}) {
  if (!loading && products.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <Link
          href={href}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
        >
          View all <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, idx) => <ProductCardSkeleton key={idx} />)
          : products
              .slice(0, 4)
              .map((p) => <ProductCard key={p.id} product={p} onQuickView={onQuickView} />)}
      </div>
    </section>
  );
}

export default function HomePage() {
  const [quickViewProduct, setQuickViewProduct] = useState<ProductCardItem | null>(null);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);

  const { data: storefront } = useQuery({
    queryKey: ['storefront-config'],
    queryFn: () =>
      apiRequest<{ banners: BannerItem[] }>('/settings/storefront'),
  });

  const { data: categories, isLoading: loadingCats } = useQuery({
    queryKey: ['categories-public'],
    queryFn: () => apiRequest<CategoryItem[]>('/categories'),
  });

  const { data: sections, isLoading: loadingSections } = useQuery({
    queryKey: ['homepage-sections'],
    queryFn: () => apiRequest<HomepageSectionsResponse>('/products/homepage-sections'),
  });

  const heroBanner = storefront?.banners?.[0];

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubscribing(true);
    try {
      await apiRequest('/settings/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: newsletterEmail }),
      });
      setNewsletterEmail('');
      toast.success('Subscribed to QSH Store updates and exclusive offers!');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Subscription failed');
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <div>
      {/* Hero Promotional Banner */}
      <section className="border-b border-border/60 bg-gradient-to-br from-slate-950 via-slate-900 to-sky-950 text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-20">
          <div className="space-y-5">
            <Badge className="bg-sky-500/20 text-sky-300 hover:bg-sky-500/25">
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              Quick Solution Hub LLP Flagship Store
            </Badge>
            <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
              {heroBanner?.title || 'Crafted Tech & Everyday Essentials'}
            </h1>
            <p className="max-w-xl text-base text-slate-300 sm:text-lg">
              {heroBanner?.subtitle ||
                'Discover thoughtfully curated electronics, precision workspace gear, and travel essentials backed by transparent pricing and verified pan-India delivery.'}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link href={heroBanner?.linkUrl || '/products'}>
                <Button size="lg" variant="accent">
                  {heroBanner?.ctaLabel || 'Explore Catalog'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/products?specialOffer=true">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-white/25 bg-white/5 text-white hover:bg-white/10"
                >
                  Special Offers
                </Button>
              </Link>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-2xl">
            <img
              src={
                heroBanner?.imageUrl ||
                'https://images.unsplash.com/photo-1498049794561-7780e7231661?w=1200'
              }
              alt={heroBanner?.title || 'QSH Store Featured Collection'}
              className="aspect-[16/10] w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Value Propositions Strip */}
      <section className="border-b border-border/60 bg-card">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 py-6 sm:grid-cols-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold">Free Express Delivery</p>
              <p className="text-xs text-muted-foreground">On orders above ₹999 across India</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold">100% Secure Razorpay & COD</p>
              <p className="text-xs text-muted-foreground">UPI, Cards, Net Banking & Pay on Delivery</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Undo2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold">Easy 7-Day Returns</p>
              <p className="text-xs text-muted-foreground">Hassle-free returns & verified refunds</p>
            </div>
          </div>
        </div>
      </section>

      {/* Product Categories */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight">Shop by Category</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Browse multi-category essentials managed in real time
            </p>
          </div>
          <Link
            href="/products"
            className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
          >
            All Categories →
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {loadingCats
            ? Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-44 animate-pulse rounded-xl bg-muted" />
              ))
            : (categories ?? []).map((cat) => (
                <Link
                  key={cat.id}
                  href={`/categories/${cat.slug}`}
                  className="group relative overflow-hidden rounded-xl border border-border/70 bg-card shadow-sm transition hover:shadow-md"
                >
                  <div className="aspect-[16/10] bg-muted">
                    <img
                      src={
                        cat.imageUrl ||
                        'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600'
                      }
                      alt={cat.name}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-4">
                    <h3 className="font-display text-base font-semibold">{cat.name}</h3>
                    <p className="text-xs text-muted-foreground">
                      {cat._count?.products ?? 0} products
                    </p>
                  </div>
                </Link>
              ))}
        </div>
      </section>

      {/* Product Shelves */}
      <ProductShelf
        title="Featured Products"
        subtitle="Hand-picked flagship items from Quick Solution Hub LLP"
        href="/products?featured=true"
        products={sections?.featured ?? []}
        loading={loadingSections}
        onQuickView={setQuickViewProduct}
      />

      <ProductShelf
        title="Best-Selling Products"
        subtitle="Most popular choices verified by customer orders"
        href="/products?sort=popularity"
        products={sections?.bestSelling ?? []}
        loading={loadingSections}
        onQuickView={setQuickViewProduct}
      />

      <ProductShelf
        title="Special Offers & Deals"
        subtitle="Limited-time price drops and curated savings"
        href="/products?specialOffer=true"
        products={sections?.specialOffers ?? []}
        loading={loadingSections}
        onQuickView={setQuickViewProduct}
      />

      <ProductShelf
        title="Top Discounted Picks"
        subtitle="Save 15% or more off MRP"
        href="/products?minDiscount=15"
        products={sections?.discounted ?? []}
        loading={loadingSections}
        onQuickView={setQuickViewProduct}
      />

      <ProductShelf
        title="Latest Arrivals"
        subtitle="Fresh additions to the QSH Store catalog"
        href="/products?sort=newest"
        products={sections?.latest ?? []}
        loading={loadingSections}
        onQuickView={setQuickViewProduct}
      />

      <ProductShelf
        title="Recommended for You"
        subtitle="Curated based on store popularity and your browsing activity"
        href="/products"
        products={sections?.recommended ?? []}
        loading={loadingSections}
        onQuickView={setQuickViewProduct}
      />

      {sections?.recentlyViewed && sections.recentlyViewed.length > 0 && (
        <ProductShelf
          title="Recently Viewed"
          subtitle="Pick up right where you left off"
          href="/products"
          products={sections.recentlyViewed}
          loading={false}
          onQuickView={setQuickViewProduct}
        />
      )}

      {/* Newsletter Section */}
      <section className="border-t border-border/70 bg-secondary/40">
        <div className="mx-auto flex max-w-4xl flex-col items-center px-4 py-14 text-center sm:px-6">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400">
            <Mail className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-display text-2xl font-bold">
            Stay updated with new arrivals & exclusive coupons
          </h2>
          <p className="mt-2 max-w-lg text-sm text-muted-foreground">
            Subscribe to Quick Solution Hub LLP updates. No spam—only product launches and seasonal offers.
          </p>
          <form onSubmit={handleSubscribe} className="mt-6 flex w-full max-w-md gap-2">
            <Input
              type="email"
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
            <Button type="submit" variant="accent" isLoading={subscribing}>
              Subscribe
            </Button>
          </form>
        </div>
      </section>

      <QuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />
    </div>
  );
}
