'use client';

import { Eye, Heart, ShoppingBag, Star, Zap } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ImageWithFallback } from '@/components/ui/image-with-fallback';
import { apiRequest, ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';

export interface ProductCardItem {
  id: string;
  name: string;
  slug: string;
  brand: string;
  sku: string;
  shortDescription?: string | null;
  mrp: number | string;
  sellingPrice: number | string;
  discountPercent: number;
  averageRating: number | string;
  reviewCount: number;
  totalStock: number;
  inStock: boolean;
  images?: Array<{ url: string; altText?: string | null }>;
  variants?: Array<{
    id: string;
    name: string;
    sku: string;
    size?: string | null;
    color?: string | null;
    priceOverride?: number | string | null;
    mrpOverride?: number | string | null;
    inventory?: { availableQuantity: number } | null;
  }>;
}

export function ProductCard({
  product,
  onQuickView,
}: {
  product: ProductCardItem;
  onQuickView?: (product: ProductCardItem) => void;
}) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [addingCart, setAddingCart] = useState(false);
  const [buyingNow, setBuyingNow] = useState(false);
  const [wishlisted, setWishlisted] = useState(false);

  const imageUrl =
    product.images?.[0]?.url ||
    'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600';
  const defaultVariantId = product.variants?.[0]?.id;

  const ensureAuth = () => {
    if (!user) {
      toast.info('Please sign in to continue');
      router.push('/login');
      return false;
    }
    return true;
  };

  const handleAddToCart = async () => {
    if (!ensureAuth()) return;
    setAddingCart(true);
    try {
      await apiRequest('/cart/items', {
        method: 'POST',
        body: JSON.stringify({
          productId: product.id,
          variantId: defaultVariantId,
          quantity: 1,
        }),
      });
      toast.success(`Added ${product.name} to cart`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to add to cart');
    } finally {
      setAddingCart(false);
    }
  };

  const handleBuyNow = async () => {
    if (!ensureAuth()) return;
    setBuyingNow(true);
    try {
      await apiRequest('/cart/items', {
        method: 'POST',
        body: JSON.stringify({
          productId: product.id,
          variantId: defaultVariantId,
          quantity: 1,
        }),
      });
      router.push('/checkout');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to proceed to checkout');
    } finally {
      setBuyingNow(false);
    }
  };

  const handleToggleWishlist = async () => {
    if (!ensureAuth()) return;
    try {
      const res = await apiRequest<{ saved: boolean }>(`/wishlist/${product.id}/toggle`, {
        method: 'POST',
      });
      setWishlisted(res.saved);
      toast.success(res.saved ? 'Saved to wishlist' : 'Removed from wishlist');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Wishlist update failed');
    }
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card text-card-foreground shadow-sm transition duration-300 hover:-translate-y-1 hover:border-sky-500/35 hover:shadow-xl hover:shadow-slate-950/10 dark:hover:shadow-black/25">
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        <Link href={`/products/${product.slug}`} className="block h-full w-full">
          <ImageWithFallback
            src={imageUrl}
            alt={product.images?.[0]?.altText || product.name}
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
          />
        </Link>

        {/* Discount Badge */}
        {product.discountPercent > 0 && (
          <Badge variant="success" className="absolute left-3 top-3 shadow-sm backdrop-blur">
            {product.discountPercent}% OFF
          </Badge>
        )}

        {/* Top-Right Quick Actions */}
        <div className="absolute right-2.5 top-2.5 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={handleToggleWishlist}
            aria-label="Toggle wishlist"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-border/60 bg-background/95 text-foreground shadow-sm backdrop-blur transition hover:scale-105 hover:text-rose-500"
          >
            <Heart
              className={`h-4 w-4 ${wishlisted ? 'fill-rose-500 text-rose-500' : ''}`}
            />
          </button>
          {onQuickView && (
            <button
              type="button"
              onClick={() => onQuickView(product)}
              aria-label="Quick view product"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-border/60 bg-background/95 text-foreground shadow-sm backdrop-blur transition hover:scale-105 hover:text-sky-600"
            >
              <Eye className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="truncate font-semibold uppercase tracking-[0.12em]">{product.brand}</span>
          {product.reviewCount > 0 ? (
            <span className="flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
              <Star className="h-3.5 w-3.5 fill-current" />
              {Number(product.averageRating).toFixed(1)}
              <span className="text-muted-foreground">({product.reviewCount})</span>
            </span>
          ) : (
            <span className="text-muted-foreground">New</span>
          )}
        </div>

        <Link
          href={`/products/${product.slug}`}
          className="mt-1.5 line-clamp-2 font-display text-sm font-semibold leading-snug text-foreground hover:text-sky-600 dark:hover:text-sky-400"
        >
          {product.name}
        </Link>

        <div className="mt-2 flex items-baseline gap-2">
          <span className="font-mono text-base font-bold text-foreground">
            {formatCurrency(product.sellingPrice)}
          </span>
          {Number(product.mrp) > Number(product.sellingPrice) && (
            <span className="font-mono text-xs text-muted-foreground line-through">
              {formatCurrency(product.mrp)}
            </span>
          )}
        </div>

        <div className="mt-2">
          {product.inStock ? (
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              In stock ({product.totalStock} available)
            </span>
          ) : (
            <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
              Out of stock
            </span>
          )}
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2 pt-3">
          <Button
            size="sm"
            variant="outline"
            disabled={!product.inStock}
            isLoading={addingCart}
            onClick={handleAddToCart}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Add
          </Button>
          <Button
            size="sm"
            variant="accent"
            disabled={!product.inStock}
            isLoading={buyingNow}
            onClick={handleBuyNow}
          >
            <Zap className="h-3.5 w-3.5" />
            Buy Now
          </Button>
        </div>
      </div>
    </article>
  );
}
