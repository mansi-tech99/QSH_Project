'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Package, Truck } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { apiRequest, ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';

interface OrderSummary {
  id: string;
  orderNumber: string;
  status: string;
  totalAmount: number | string;
  paymentMethod: string;
  placedAt: string;
  items: Array<{ id: string; productNameSnap: string; quantity: number; lineTotal: number | string }>;
  shipment?: { trackingNumber?: string | null; partner?: string | null } | null;
}

export default function MyOrdersPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['my-orders'],
    queryFn: () => apiRequest<{ items: OrderSummary[] }>('/orders/me'),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <Package className="mx-auto h-12 w-12 text-muted-foreground" />
        <h1 className="mt-4 font-display text-2xl font-bold">Sign in to view your orders</h1>
        <Link href="/login">
          <Button variant="accent" className="mt-6">
            Sign In
          </Button>
        </Link>
      </div>
    );
  }

  const cancelOrder = async (orderId: string) => {
    try {
      await apiRequest(`/orders/${orderId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Customer requested cancellation' }),
      });
      toast.success('Order cancelled');
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to cancel order');
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold">My Orders</h1>
          <p className="text-sm text-muted-foreground">
            Track deliveries, download order summaries, or manage cancellations & returns.
          </p>
        </div>
        <Link href="/returns">
          <Button variant="outline" size="sm">
            Returns & Refunds
          </Button>
        </Link>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-36 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-14 text-center">
          <Package className="mx-auto h-10 w-10 text-muted-foreground" />
          <p className="mt-3 font-display text-lg font-semibold">No orders placed yet</p>
          <Link href="/products">
            <Button variant="accent" className="mt-4">
              Browse Products
            </Button>
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {data.items.map((o) => {
            const canCancel = ['ORDER_PLACED', 'PAYMENT_CONFIRMED', 'PROCESSING'].includes(o.status);
            return (
              <Card key={o.id}>
                <CardContent className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
                    <div>
                      <span className="font-mono text-sm font-bold">{o.orderNumber}</span>
                      <span className="ml-3 text-xs text-muted-foreground">
                        Placed on {new Date(o.placedAt).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={o.status === 'DELIVERED' ? 'success' : o.status === 'CANCELLED' ? 'danger' : 'default'}>
                        {o.status.replace(/_/g, ' ')}
                      </Badge>
                      <span className="font-mono font-bold">{formatCurrency(o.totalAmount)}</span>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1 text-sm">
                    {o.items.map((it) => (
                      <div key={it.id} className="flex justify-between text-muted-foreground">
                        <span>
                          {it.productNameSnap} × {it.quantity}
                        </span>
                        <span className="font-mono">{formatCurrency(it.lineTotal)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link href={`/orders/${o.orderNumber}/track`}>
                      <Button size="sm" variant="accent">
                        <Truck className="h-4 w-4" />
                        Track & Details
                      </Button>
                    </Link>
                    {canCancel && (
                      <Button size="sm" variant="outline" onClick={() => cancelOrder(o.id)}>
                        Cancel Order
                      </Button>
                    )}
                    {o.status === 'DELIVERED' && (
                      <Link href={`/returns?orderId=${o.id}`}>
                        <Button size="sm" variant="outline">
                          Request Return
                        </Button>
                      </Link>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
