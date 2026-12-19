'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ArrowUp, Mail, ShieldCheck, Sparkles, Truck, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ProductCard, ProductCardItem } from '@/components/products/product-card';
import { ProductCardSkeleton } from '@/components/products/product-skeleton';
import { QuickViewModal } from '@/components/products/quick-view-modal';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ImageWithFallback } from '@/components/ui/image-with-fallback';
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
  featured = false,
}: {
  title: string;
  subtitle: string;
  href: string;
  products: ProductCardItem[];
  loading: boolean;
  onQuickView: (p: ProductCardItem) => void;
  featured?: boolean;
}) {
  if (!loading && products.length === 0) return null;

  return (
    <ScrollReveal className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <section
        className={
          featured
            ? 'featured-glow relative overflow-hidden rounded-[2rem] border border-sky-400/20 bg-gradient-to-br from-slate-950 via-slate-900 to-sky-950 p-5 shadow-2xl shadow-slate-950/10 sm:p-8 lg:p-10'
            : ''
        }
      >
        <div className={featured ? 'relative z-10' : ''}>
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              {featured && (
                <Badge className="mb-3 border border-white/10 bg-white/10 text-sky-200 hover:bg-white/15">
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  QSH curated edit
                </Badge>
              )}
              <h2
                className={`font-display text-2xl font-bold tracking-tight sm:text-3xl ${
                  featured ? 'text-white' : ''
                }`}
              >
                {title}
              </h2>
              <p className={`mt-1 text-sm ${featured ? 'text-slate-300' : 'text-muted-foreground'}`}>
                {subtitle}
              </p>
            </div>
            <Link
              href={href}
              className={`inline-flex items-center gap-1.5 text-sm font-semibold transition hover:gap-2.5 hover:underline ${
                featured ? 'text-sky-200' : 'text-sky-600 dark:text-sky-400'
              }`}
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
        </div>
      </section>
    </ScrollReveal>
  );
}

export default function HomePage() {
  const [quickViewProduct, setQuickViewProduct] = useState<ProductCardItem | null>(null);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    let frame = 0;
    const updateVisibility = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        setShowBackToTop(window.scrollY > 480);
        frame = 0;
      });
    };

    updateVisibility();
    window.addEventListener('scroll', updateVisibility, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateVisibility);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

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
      <section className="relative isolate overflow-hidden border-b border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-sky-950 text-white">
        <div className="featured-glow pointer-events-none absolute inset-0 opacity-80" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 sm:px-6 lg:min-h-[560px] lg:grid-cols-[0.95fr_1.05fr] lg:px-8 lg:py-20">
          <div className="home-hero-copy space-y-6">
            <Badge className="bg-sky-500/20 text-sky-300 hover:bg-sky-500/25">
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              Quick Solution Hub LLP Flagship Store
            </Badge>
            <h1 className="max-w-2xl font-display text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              {heroBanner?.title || 'Crafted Tech & Everyday Essentials'}
            </h1>
            <p className="max-w-xl text-base leading-7 text-slate-300 sm:text-lg sm:leading-8">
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
            <div className="flex items-center gap-3 pt-2 text-xs font-medium text-slate-400 sm:text-sm">
              <span className="flex h-8 w-5 items-start justify-center rounded-full border border-white/30 p-1">
                <span className="h-1.5 w-1 rounded-full bg-sky-300 motion-safe:animate-bounce" />
              </span>
              Scroll to discover the collection
            </div>
          </div>

          <div className="home-hero-art relative overflow-hidden rounded-[1.75rem] border border-white/15 bg-white shadow-2xl shadow-black/30 ring-1 ring-white/10">
            <ImageWithFallback
              src={
                heroBanner?.imageUrl ||
                'https://images.unsplash.com/photo-1498049794561-7780e7231661?w=1200'
              }
              alt={heroBanner?.title || 'QSH Store Featured Collection'}
              className="aspect-[16/10] w-full object-cover"
              loading="eager"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/15 via-transparent to-white/10" />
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
      <ScrollReveal className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <section>
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-600 dark:text-sky-400">
                Browse the edit
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">
                Shop by Category
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Find thoughtful essentials for every part of your day
              </p>
            </div>
            <Link
              href="/products"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-600 transition hover:gap-2.5 hover:underline dark:text-sky-400"
            >
              All categories <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {loadingCats
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="aspect-[4/3] animate-pulse rounded-2xl bg-muted" />
                ))
              : (categories ?? []).map((cat) => (
                  <Link
                    key={cat.id}
                    href={`/categories/${cat.slug}`}
                    className="group relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-950 shadow-sm ring-1 ring-slate-900/5 transition duration-300 hover:-translate-y-1 hover:shadow-xl"
                  >
                    <ImageWithFallback
                      src={
                        cat.imageUrl ||
                        'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600'
                      }
                      alt={cat.name}
                      className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 sm:p-5">
                      <div className="text-white">
                        <p className="text-xs font-medium text-slate-300">
                          {cat._count?.products ?? 0} curated products
                        </p>
                        <h3 className="mt-1 font-display text-lg font-semibold leading-tight">
                          {cat.name}
                        </h3>
                      </div>
                      <span className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/30 bg-white/10 text-white backdrop-blur transition group-hover:bg-white group-hover:text-slate-950">
                        <ArrowRight className="h-4 w-4" />
                      </span>
                    </div>
                  </Link>
                ))}
          </div>
        </section>
      </ScrollReveal>

      {/* Product Shelves */}
      <ProductShelf
        title="Featured picks"
        subtitle="Four standout finds, curated for the way you live and work."
        href="/products?featured=true"
        products={sections?.featured ?? []}
        loading={loadingSections}
        onQuickView={setQuickViewProduct}
        featured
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
      <ScrollReveal>
        <section className="mt-8 border-y border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white">
          <div className="mx-auto flex max-w-4xl flex-col items-center px-4 py-16 text-center sm:px-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-400/15 text-sky-300 ring-1 ring-sky-300/20">
              <Mail className="h-6 w-6" />
            </div>
            <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-sky-300">
              The QSH edit
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
              Good finds. Straight to your inbox.
            </h2>
            <p className="mt-2 max-w-lg text-sm leading-6 text-slate-300">
              New arrivals, thoughtful picks, and occasional offers—only the useful things.
            </p>
            <form onSubmit={handleSubscribe} className="mt-7 flex w-full max-w-md flex-col gap-2 sm:flex-row">
              <Input
                type="email"
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="border-white/15 bg-white/10 text-white placeholder:text-slate-400"
              />
              <Button type="submit" variant="accent" isLoading={subscribing} className="shrink-0">
                Subscribe
              </Button>
            </form>
          </div>
        </section>
      </ScrollReveal>

      <QuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />
      <Button
        type="button"
        variant="accent"
        size="icon"
        aria-label="Back to top"
        title="Back to top"
        aria-hidden={!showBackToTop}
        tabIndex={showBackToTop ? 0 : -1}
        disabled={!showBackToTop}
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        className={`fixed bottom-5 right-5 z-40 h-12 w-12 rounded-full shadow-lg transition-all duration-200 ${
          showBackToTop
            ? 'translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-3 opacity-0'
        }`}
      >
        <ArrowUp className="h-5 w-5" />
      </Button>
    </div>
  );
}
