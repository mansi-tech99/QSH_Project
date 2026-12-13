'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';

export default function ReturnsAndRefundsPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [orderId, setOrderId] = useState('');
  const [reason, setReason] = useState('Damaged or defective item');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data: ordersData } = useQuery({
    queryKey: ['my-orders-for-return'],
    queryFn: () =>
      apiRequest<{ items: Array<{ id: string; orderNumber: string; status: string }> }>('/orders/me'),
    enabled: Boolean(user),
  });

  const { data: history } = useQuery({
    queryKey: ['my-returns-history'],
    queryFn: () =>
      apiRequest<{
        returns: Array<{
          id: string;
          returnNumber: string;
          reason: string;
          status: string;
          createdAt: string;
          order: { orderNumber: string };
        }>;
        refunds: Array<{
          id: string;
          amount: number | string;
          status: string;
          gatewayRefundId?: string | null;
          order: { orderNumber: string };
        }>;
      }>('/returns/me'),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <RotateCcw className="mx-auto h-12 w-12 text-muted-foreground" />
        <h1 className="mt-4 font-display text-2xl font-bold">Sign in to manage returns</h1>
        <Link href="/login">
          <Button variant="accent" className="mt-6">
            Sign In
          </Button>
        </Link>
      </div>
    );
  }

  const deliveredOrders = (ordersData?.items ?? []).filter((o) => o.status === 'DELIVERED');

  const submitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderId) {
      toast.error('Please select a delivered order');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/returns', {
        method: 'POST',
        body: JSON.stringify({ orderId, reason, description }),
      });
      setDescription('');
      toast.success('Return request submitted');
      queryClient.invalidateQueries({ queryKey: ['my-returns-history'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Return request failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <h1 className="font-display text-3xl font-bold">Returns & Refunds</h1>
        <p className="text-sm text-muted-foreground">
          Request eligible product returns and track refund settlements.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Request a Return</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitReturn} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Delivered Order
                </label>
                <select
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
                  required
                >
                  <option value="">Select eligible delivered order</option>
                  {deliveredOrders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderNumber}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Reason</label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
                >
                  <option>Damaged or defective item</option>
                  <option>Wrong product or variant delivered</option>
                  <option>Missing parts or accessories</option>
                  <option>Quality not as expected</option>
                </select>
              </div>
              <Input
                placeholder="Additional details..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <Button type="submit" variant="accent" isLoading={submitting}>
                Submit Return Request
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Return & Refund History</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {(history?.returns ?? []).length === 0 && (history?.refunds ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No return or refund records yet.</p>
            ) : (
              <>
                {history?.returns.map((r) => (
                  <div key={r.id} className="rounded-lg border border-border p-3 text-sm">
                    <div className="flex justify-between">
                      <span className="font-mono font-semibold">{r.returnNumber}</span>
                      <Badge>{r.status}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Order {r.order.orderNumber} • {r.reason}
                    </p>
                  </div>
                ))}
                {history?.refunds.map((rf) => (
                  <div key={rf.id} className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
                    <div className="flex justify-between">
                      <span className="font-semibold">Refund ({rf.order.orderNumber})</span>
                      <span className="font-mono font-bold">{formatCurrency(rf.amount)}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Status: {rf.status} • Ref: {rf.gatewayRefundId || '-'}
                    </p>
                  </div>
                ))}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
