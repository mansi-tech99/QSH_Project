'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Heart,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  Zap,
} from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { ProductCard, ProductCardItem } from '@/components/products/product-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ImageWithFallback } from '@/components/ui/image-with-fallback';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { apiRequest, ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';

interface ProductDetail extends ProductCardItem {
  description: string;
  specifications: Record<string, string>;
  gstRate: number | string;
  weightGrams: number;
  category: { id: string; name: string; slug: string };
  reviews: Array<{
    id: string;
    rating: number;
    title?: string | null;
    comment: string;
    isVerifiedPurchase: boolean;
    createdAt: string;
    user: { id: string; fullName: string };
  }>;
  relatedProducts: ProductCardItem[];
  frequentlyBoughtTogether: ProductCardItem[];
}

export default function ProductDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const { data: product, isLoading } = useQuery({
    queryKey: ['product-detail', params.slug],
    queryFn: () => apiRequest<ProductDetail>(`/products/${params.slug}`),
  });

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);

  // PIN Code Checker
  const [pincode, setPincode] = useState('');
  const [pinResult, setPinResult] = useState<{
    estimatedDays: number;
    estimatedDeliveryDate: string;
    shippingCharge: number;
    isSimulated: boolean;
  } | null>(null);
  const [checkingPin, setCheckingPin] = useState(false);

  // Review Form
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  if (isLoading) {
    return (
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:px-8">
        <Skeleton className="aspect-square w-full rounded-2xl" />
        <div className="space-y-4">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold">Product not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This item may have been unpublished or removed.
        </p>
        <Button className="mt-6" onClick={() => router.push('/products')}>
          Browse All Products
        </Button>
      </div>
    );
  }

  const activeVariant =
    product.variants?.find((v) => v.id === selectedVariantId) ?? product.variants?.[0];
  const displayPrice = activeVariant?.priceOverride ?? product.sellingPrice;
  const displayMrp = activeVariant?.mrpOverride ?? product.mrp;
  const availableStock = activeVariant
    ? (activeVariant.inventory?.availableQuantity ?? 0)
    : product.totalStock;
  const displaySku = activeVariant?.sku ?? product.sku;
  const images =
    product.images && product.images.length > 0
      ? product.images
      : [{ url: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=900', altText: product.name }];

  const handleCartAction = async (buyNow: boolean) => {
    if (!user) {
      toast.info('Please sign in to add items to your cart');
      router.push('/login');
      return;
    }
    setAdding(true);
    try {
      await apiRequest('/cart/items', {
        method: 'POST',
        body: JSON.stringify({
          productId: product.id,
          variantId: activeVariant?.id,
          quantity,
        }),
      });
      if (buyNow) {
        router.push('/checkout');
      } else {
        toast.success('Added to your shopping cart');
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not update cart');
    } finally {
      setAdding(false);
    }
  };

  const handleToggleWishlist = async () => {
    if (!user) {
      toast.info('Please sign in to save items');
      router.push('/login');
      return;
    }
    try {
      const res = await apiRequest<{ saved: boolean }>(`/wishlist/${product.id}/toggle`, {
        method: 'POST',
      });
      toast.success(res.saved ? 'Added to wishlist' : 'Removed from wishlist');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Wishlist error');
    }
  };

  const handleCheckPincode = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckingPin(true);
    try {
      const res = await apiRequest<{
        estimatedDays: number;
        estimatedDeliveryDate: string;
        shippingCharge: number;
        isSimulated: boolean;
      }>(`/shipping/check-pincode?pincode=${encodeURIComponent(pincode)}&weightGrams=${product.weightGrams || 500}`);
      setPinResult(res);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Invalid PIN code');
    } finally {
      setCheckingPin(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push('/login');
      return;
    }
    setSubmittingReview(true);
    try {
      await apiRequest('/reviews', {
        method: 'POST',
        body: JSON.stringify({
          productId: product.id,
          rating,
          title: reviewTitle,
          comment: reviewComment,
        }),
      });
      setReviewTitle('');
      setReviewComment('');
      toast.success('Thank you! Your verified review has been published.');
      queryClient.invalidateQueries({ queryKey: ['product-detail', params.slug] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid gap-10 lg:grid-cols-2">
        {/* Image Gallery */}
        <div className="space-y-4">
          <div className="aspect-square overflow-hidden rounded-2xl border border-border/70 bg-muted">
            <ImageWithFallback
              src={images[activeImageIdx]?.url || images[0].url}
              alt={images[activeImageIdx]?.altText || product.name}
              className="h-full w-full object-cover"
              loading="eager"
            />
          </div>
          {images.length > 1 && (
            <div className="grid grid-cols-5 gap-3">
              {images.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={`aspect-square overflow-hidden rounded-lg border-2 transition ${
                    activeImageIdx === idx ? 'border-sky-600' : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <ImageWithFallback src={img.url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Product Info */}
        <div className="space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                {product.brand}
              </span>
              <span>•</span>
              <span>{product.category.name}</span>
              <span>•</span>
              <span className="font-mono">SKU: {displaySku}</span>
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">
              {product.name}
            </h1>
            <div className="mt-3 flex items-center gap-3">
              {product.reviewCount > 0 ? (
                <>
                  <Badge variant="warning" className="gap-1">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    {Number(product.averageRating).toFixed(1)}
                  </Badge>
                  <span className="text-sm text-muted-foreground">
                    {product.reviewCount} customer reviews
                  </span>
                </>
              ) : (
                <>
                  <Badge variant="outline">New</Badge>
                  <span className="text-sm text-muted-foreground">No customer reviews yet</span>
                </>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border/70 bg-card p-4">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-3xl font-bold">{formatCurrency(displayPrice)}</span>
              {Number(displayMrp) > Number(displayPrice) && (
                <span className="font-mono text-base text-muted-foreground line-through">
                  {formatCurrency(displayMrp)}
                </span>
              )}
              {product.discountPercent > 0 && (
                <Badge variant="success">{product.discountPercent}% OFF</Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Inclusive of {Number(product.gstRate)}% GST
            </p>
            <p className="mt-2 text-sm font-medium">
              {availableStock > 0 ? (
                <span className="text-emerald-600 dark:text-emerald-400">
                  In stock — {availableStock} units available
                </span>
              ) : (
                <span className="text-rose-600 dark:text-rose-400">Currently Out of Stock</span>
              )}
            </p>
          </div>

          {/* Variants */}
          {product.variants && product.variants.length > 0 && (
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Select Variant (Color / Size / Model)
              </label>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => {
                  const isActive = (activeVariant?.id ?? '') === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantId(v.id)}
                      className={`rounded-lg border px-4 py-2 text-sm font-medium transition ${
                        isActive
                          ? 'border-sky-600 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                          : 'border-border bg-card hover:bg-secondary'
                      }`}
                    >
                      {v.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity & Actions */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center rounded-lg border border-input bg-card">
              <button
                type="button"
                className="px-3 py-2 text-sm font-bold"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              >
                -
              </button>
              <span className="w-10 text-center font-mono text-sm">{quantity}</span>
              <button
                type="button"
                className="px-3 py-2 text-sm font-bold"
                onClick={() => setQuantity((q) => Math.min(Math.max(1, availableStock), q + 1))}
              >
                +
              </button>
            </div>

            <Button
              size="lg"
              variant="outline"
              disabled={availableStock <= 0}
              isLoading={adding}
              onClick={() => handleCartAction(false)}
              className="flex-1"
            >
              <ShoppingBag className="h-4 w-4" />
              Add to Cart
            </Button>
            <Button
              size="lg"
              variant="accent"
              disabled={availableStock <= 0}
              isLoading={adding}
              onClick={() => handleCartAction(true)}
              className="flex-1"
            >
              <Zap className="h-4 w-4" />
              Buy Now
            </Button>
            <Button
              size="lg"
              variant="ghost"
              onClick={handleToggleWishlist}
              aria-label="Add to wishlist"
            >
              <Heart className="h-5 w-5" />
            </Button>
          </div>

          {/* Delivery PIN Code Checker */}
          <Card>
            <CardContent className="p-4">
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
                <MapPin className="h-4 w-4 text-sky-600" />
                Check Delivery Availability
              </p>
              <form onSubmit={handleCheckPincode} className="flex gap-2">
                <Input
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="Enter 6-digit PIN code (e.g. 560001)"
                  maxLength={6}
                />
                <Button type="submit" variant="secondary" isLoading={checkingPin}>
                  Check
                </Button>
              </form>
              {pinResult && (
                <div className="mt-3 flex items-start gap-2 rounded-lg bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                  <Truck className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">
                      Estimated Delivery in {pinResult.estimatedDays} days (by{' '}
                      {new Date(pinResult.estimatedDeliveryDate).toLocaleDateString('en-IN', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                      })}
                      )
                    </p>
                    <p>
                      Standard Shipping: {formatCurrency(pinResult.shippingCharge)} (Free above ₹999)
                      {pinResult.isSimulated ? ' • Sandbox estimate' : ''}
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Description & Specifications */}
          <div className="space-y-4 border-t border-border/70 pt-6">
            <div>
              <h2 className="font-display text-lg font-semibold">Product Description</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                {product.description}
              </p>
            </div>

            {product.specifications && Object.keys(product.specifications).length > 0 && (
              <div>
                <h2 className="font-display text-lg font-semibold">Specifications</h2>
                <dl className="mt-2 divide-y divide-border/70 rounded-xl border border-border/70 bg-card text-sm">
                  {Object.entries(product.specifications).map(([k, v]) => (
                    <div key={k} className="grid grid-cols-3 gap-4 px-4 py-2.5">
                      <dt className="font-medium text-muted-foreground">{k}</dt>
                      <dd className="col-span-2 font-medium">{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Frequently Bought Together & Similar Products */}
      {product.frequentlyBoughtTogether?.length > 0 && (
        <section className="mt-14 border-t border-border/70 pt-10">
          <h2 className="mb-6 font-display text-2xl font-bold">Frequently Bought Together</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {product.frequentlyBoughtTogether.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {product.relatedProducts?.length > 0 && (
        <section className="mt-14 border-t border-border/70 pt-10">
          <h2 className="mb-6 font-display text-2xl font-bold">Similar Products</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {product.relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Customer Reviews */}
      <section className="mt-14 grid gap-8 border-t border-border/70 pt-10 lg:grid-cols-3">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Write a Verified Review</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmitReview} className="space-y-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Rating</label>
                <select
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
                >
                  <option value={5}>5 Stars — Excellent</option>
                  <option value={4}>4 Stars — Very Good</option>
                  <option value={3}>3 Stars — Average</option>
                  <option value={2}>2 Stars — Below Average</option>
                  <option value={1}>1 Star — Poor</option>
                </select>
              </div>
              <Input
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Review headline"
              />
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share your experience with this product..."
                rows={4}
                required
                className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm"
              />
              <Button type="submit" variant="accent" className="w-full" isLoading={submittingReview}>
                Submit Review
              </Button>
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Verified purchase check enforced on backend.
              </p>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          <h2 className="font-display text-2xl font-bold">
            Customer Reviews ({product.reviews.length})
          </h2>
          {product.reviews.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              No reviews yet. Be the first verified buyer to review this product!
            </p>
          ) : (
            product.reviews.map((rev) => (
              <Card key={rev.id}>
                <CardContent className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{rev.user.fullName}</span>
                      {rev.isVerifiedPurchase && (
                        <Badge variant="success" className="gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Verified Purchase
                        </Badge>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {new Date(rev.createdAt).toLocaleDateString('en-IN')}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-1 text-amber-500">
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-current" />
                    ))}
                  </div>
                  {rev.title && <p className="mt-2 font-semibold">{rev.title}</p>}
                  <p className="mt-1 text-sm text-muted-foreground">{rev.comment}</p>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
