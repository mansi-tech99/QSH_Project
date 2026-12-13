'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { apiRequest, ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';

interface WishlistItem {
  id: string;
  productId: string;
  isAvailable: boolean;
  totalStock: number;
  product: {
    id: string;
    name: string;
    slug: string;
    brand: string;
    mrp: number;
    sellingPrice: number;
    discountPercent: number;
    imageUrl?: string | null;
  };
}

export default function WishlistPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const { data: items, isLoading } = useQuery({
    queryKey: ['wishlist-items'],
    queryFn: () => apiRequest<WishlistItem[]>('/wishlist'),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <Heart className="mx-auto h-12 w-12 text-muted-foreground" />
        <h1 className="mt-4 font-display text-2xl font-bold">Sign in to access your wishlist</h1>
        <Link href="/login">
          <Button variant="accent" className="mt-6">
            Sign In
          </Button>
        </Link>
      </div>
    );
  }

  const moveToCart = async (productId: string) => {
    try {
      await apiRequest(`/wishlist/${productId}/move-to-cart`, { method: 'POST' });
      queryClient.invalidateQueries({ queryKey: ['wishlist-items'] });
      toast.success('Moved to shopping cart');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to move item');
    }
  };

  const remove = async (productId: string) => {
    await apiRequest(`/wishlist/${productId}`, { method: 'DELETE' });
    queryClient.invalidateQueries({ queryKey: ['wishlist-items'] });
    toast.info('Removed from wishlist');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="mb-8 font-display text-3xl font-bold">My Wishlist</h1>

      {isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-64 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : !items || items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-14 text-center">
          <Heart className="mx-auto h-10 w-10 text-muted-foreground" />
          <p className="mt-3 font-display text-lg font-semibold">Your wishlist is empty</p>
          <Link href="/products">
            <Button variant="outline" className="mt-4">
              Explore Products
            </Button>
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((w) => (
            <Card key={w.id} className="overflow-hidden">
              <div className="aspect-[4/3] bg-muted">
                <img
                  src={
                    w.product.imageUrl ||
                    'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600'
                  }
                  alt={w.product.name}
                  className="h-full w-full object-cover"
                />
              </div>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{w.product.brand}</span>
                  {w.isAvailable ? (
                    <Badge variant="success">Available</Badge>
                  ) : (
                    <Badge variant="danger">Unavailable</Badge>
                  )}
                </div>
                <Link
                  href={`/products/${w.product.slug}`}
                  className="block font-display text-base font-semibold hover:text-sky-600"
                >
                  {w.product.name}
                </Link>
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-lg font-bold">
                    {formatCurrency(w.product.sellingPrice)}
                  </span>
                  {w.product.mrp > w.product.sellingPrice && (
                    <span className="font-mono text-xs text-muted-foreground line-through">
                      {formatCurrency(w.product.mrp)}
                    </span>
                  )}
                </div>
                <div className="flex gap-2 pt-2">
                  <Button
                    variant="accent"
                    size="sm"
                    className="flex-1"
                    disabled={!w.isAvailable}
                    onClick={() => moveToCart(w.productId)}
                  >
                    <ShoppingBag className="h-4 w-4" />
                    Move to Cart
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => remove(w.productId)}
                    aria-label="Remove from wishlist"
                  >
                    <Trash2 className="h-4 w-4 text-rose-500" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
