'use client';

import { ShoppingBag, X, Zap } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { ProductCardItem } from '@/components/products/product-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { apiRequest, ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';

export function QuickViewModal({
  product,
  onClose,
}: {
  product: ProductCardItem | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(
    product?.variants?.[0]?.id,
  );
  const [loading, setLoading] = useState(false);

  if (!product) return null;

  const activeVariant =
    product.variants?.find((v) => v.id === selectedVariantId) ?? product.variants?.[0];
  const price = activeVariant?.priceOverride ?? product.sellingPrice;
  const mrp = activeVariant?.mrpOverride ?? product.mrp;
  const stock = activeVariant
    ? (activeVariant.inventory?.availableQuantity ?? 0)
    : product.totalStock;

  const addAndGo = async (checkout: boolean) => {
    if (!user) {
      toast.info('Please sign in first');
      router.push('/login');
      return;
    }
    setLoading(true);
    try {
      await apiRequest('/cart/items', {
        method: 'POST',
        body: JSON.stringify({
          productId: product.id,
          variantId: activeVariant?.id,
          quantity: 1,
        }),
      });
      onClose();
      if (checkout) router.push('/checkout');
      else toast.success('Added to cart');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Action failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative grid w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl md:grid-cols-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick view"
          className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-background/90 shadow"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="aspect-square bg-muted">
          <img
            src={
              product.images?.[0]?.url ||
              'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600'
            }
            alt={product.name}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="flex flex-col p-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {product.brand} • SKU {activeVariant?.sku ?? product.sku}
          </span>
          <h3 className="mt-1 font-display text-xl font-bold">{product.name}</h3>
          {product.shortDescription && (
            <p className="mt-2 text-sm text-muted-foreground">{product.shortDescription}</p>
          )}

          <div className="mt-4 flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-bold">{formatCurrency(price)}</span>
            {Number(mrp) > Number(price) && (
              <span className="font-mono text-sm text-muted-foreground line-through">
                {formatCurrency(mrp)}
              </span>
            )}
            {product.discountPercent > 0 && (
              <Badge variant="success">{product.discountPercent}% OFF</Badge>
            )}
          </div>

          {product.variants && product.variants.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Select Option
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      (activeVariant?.id ?? '') === v.id
                        ? 'border-sky-600 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                        : 'border-border hover:bg-secondary'
                    }`}
                  >
                    {v.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="mt-3 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            {stock > 0 ? `${stock} units ready to ship` : 'Currently out of stock'}
          </p>

          <div className="mt-auto flex flex-col gap-2 pt-5">
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                disabled={stock <= 0}
                isLoading={loading}
                onClick={() => addAndGo(false)}
              >
                <ShoppingBag className="h-4 w-4" />
                Add to Cart
              </Button>
              <Button
                variant="accent"
                disabled={stock <= 0}
                isLoading={loading}
                onClick={() => addAndGo(true)}
              >
                <Zap className="h-4 w-4" />
                Buy Now
              </Button>
            </div>
            <Link
              href={`/products/${product.slug}`}
              onClick={onClose}
              className="text-center text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              View full specifications & reviews →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
