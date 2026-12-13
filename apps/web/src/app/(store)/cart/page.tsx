'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ShoppingBag, Tag, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { apiRequest, ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';

export interface CartSummaryResponse {
  cartId: string;
  items: Array<{
    id: string;
    productId: string;
    variantId?: string | null;
    slug: string;
    name: string;
    brand: string;
    variantName?: string | null;
    sku: string;
    imageUrl?: string | null;
    quantity: number;
    unitMrp: number;
    unitPrice: number;
    lineTotal: number;
    availableStock: number;
    inStock: boolean;
  }>;
  itemCount: number;
  totalMrp: number;
  totalSavingsOnMrp: number;
  subtotal: number;
  couponCode: string | null;
  discountAmount: number;
  taxIncludedAmount: number;
  shippingCharge: number;
  freeShippingThreshold: number;
  totalPayable: number;
  hasStockIssues: boolean;
}

export default function CartPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const [couponInput, setCouponInput] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  const { data: cart, isLoading } = useQuery({
    queryKey: ['cart-summary'],
    queryFn: () => apiRequest<CartSummaryResponse>('/cart'),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <ShoppingBag className="mx-auto h-12 w-12 text-muted-foreground" />
        <h1 className="mt-4 font-display text-2xl font-bold">Sign in to view your cart</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your shopping cart syncs automatically with your QSH Store account across devices.
        </p>
        <Link href="/login">
          <Button variant="accent" className="mt-6">
            Sign In
          </Button>
        </Link>
      </div>
    );
  }

  const updateQty = async (itemId: string, quantity: number) => {
    try {
      await apiRequest(`/cart/items/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity }),
      });
      queryClient.invalidateQueries({ queryKey: ['cart-summary'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to update quantity');
    }
  };

  const removeItem = async (itemId: string) => {
    try {
      await apiRequest(`/cart/items/${itemId}`, { method: 'DELETE' });
      queryClient.invalidateQueries({ queryKey: ['cart-summary'] });
      toast.success('Removed from cart');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to remove item');
    }
  };

  const applyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setApplyingCoupon(true);
    try {
      await apiRequest('/cart/coupon', {
        method: 'POST',
        body: JSON.stringify({ code: couponInput.trim() }),
      });
      setCouponInput('');
      toast.success('Coupon applied!');
      queryClient.invalidateQueries({ queryKey: ['cart-summary'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Invalid coupon');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const removeCoupon = async () => {
    await apiRequest('/cart/coupon', { method: 'DELETE' });
    queryClient.invalidateQueries({ queryKey: ['cart-summary'] });
    toast.info('Coupon removed');
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-10">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <ShoppingBag className="mx-auto h-12 w-12 text-muted-foreground" />
        <h1 className="mt-4 font-display text-2xl font-bold">Your shopping cart is empty</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Discover electronics, workspace gear, and everyday essentials from Quick Solution Hub LLP.
        </p>
        <Link href="/products">
          <Button variant="accent" className="mt-6">
            Start Shopping
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="mb-8 font-display text-3xl font-bold tracking-tight">
        Shopping Cart ({cart.itemCount} items)
      </h1>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {cart.items.map((item) => (
            <Card key={item.id}>
              <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                <img
                  src={
                    item.imageUrl ||
                    'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=300'
                  }
                  alt={item.name}
                  className="h-24 w-24 rounded-lg object-cover bg-muted"
                />
                <div className="flex-1">
                  <p className="text-xs font-medium uppercase text-muted-foreground">
                    {item.brand} • {item.sku}
                  </p>
                  <Link
                    href={`/products/${item.slug}`}
                    className="font-display text-base font-semibold hover:text-sky-600"
                  >
                    {item.name}
                  </Link>
                  {item.variantName && (
                    <p className="text-xs text-muted-foreground">Variant: {item.variantName}</p>
                  )}
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="font-mono font-bold">{formatCurrency(item.unitPrice)}</span>
                    {item.unitMrp > item.unitPrice && (
                      <span className="font-mono text-xs text-muted-foreground line-through">
                        {formatCurrency(item.unitMrp)}
                      </span>
                    )}
                  </div>
                  {!item.inStock && (
                    <Badge variant="danger" className="mt-1">
                      Insufficient stock ({item.availableStock} left)
                    </Badge>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center rounded-lg border border-input">
                    <button
                      type="button"
                      className="px-3 py-1.5 text-sm font-bold"
                      onClick={() => updateQty(item.id, item.quantity - 1)}
                    >
                      -
                    </button>
                    <span className="w-8 text-center font-mono text-sm">{item.quantity}</span>
                    <button
                      type="button"
                      className="px-3 py-1.5 text-sm font-bold"
                      onClick={() => updateQty(item.id, item.quantity + 1)}
                    >
                      +
                    </button>
                  </div>

                  <div className="w-24 text-right font-mono font-bold">
                    {formatCurrency(item.lineTotal)}
                  </div>

                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => removeItem(item.id)}
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-4 w-4 text-rose-500" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Summary & Coupon */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Order Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={applyCoupon} className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Coupon code (e.g. QSH10)"
                  className="pl-9 uppercase"
                />
              </div>
              <Button type="submit" variant="secondary" isLoading={applyingCoupon}>
                Apply
              </Button>
            </form>

            {cart.couponCode && (
              <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                <span>
                  Applied: <strong>{cart.couponCode}</strong> (-{formatCurrency(cart.discountAmount)})
                </span>
                <button type="button" onClick={removeCoupon} className="underline">
                  Remove
                </button>
              </div>
            )}

            <div className="space-y-2 border-t border-border/70 pt-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total MRP</span>
                <span className="font-mono">{formatCurrency(cart.totalMrp)}</span>
              </div>
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                <span>Discount on MRP</span>
                <span className="font-mono">-{formatCurrency(cart.totalSavingsOnMrp)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-mono">{formatCurrency(cart.subtotal)}</span>
              </div>
              {cart.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Coupon Discount</span>
                  <span className="font-mono">-{formatCurrency(cart.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Included GST</span>
                <span className="font-mono">{formatCurrency(cart.taxIncludedAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Delivery Charge</span>
                <span className="font-mono">
                  {cart.shippingCharge === 0 ? 'FREE' : formatCurrency(cart.shippingCharge)}
                </span>
              </div>
              <div className="flex justify-between border-t border-border/70 pt-3 text-base font-bold">
                <span>Total Payable</span>
                <span className="font-mono">{formatCurrency(cart.totalPayable)}</span>
              </div>
            </div>

            <Link href="/checkout" className="block">
              <Button
                variant="accent"
                size="lg"
                className="w-full"
                disabled={cart.hasStockIssues}
              >
                Proceed to Checkout
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
