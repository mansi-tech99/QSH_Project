'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Truck } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';

const ORDER_STATUSES = [
  'ORDER_PLACED',
  'PAYMENT_CONFIRMED',
  'PROCESSING',
  'PACKED',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
];

export default function AdminOrdersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const { data } = useQuery({
    queryKey: ['admin-orders', search, statusFilter],
    queryFn: () => {
      const qs = new URLSearchParams({ limit: '40' });
      if (search) qs.set('search', search);
      if (statusFilter) qs.set('status', statusFilter);
      return apiRequest<{
        items: Array<{
          id: string;
          orderNumber: string;
          status: string;
          totalAmount: number | string;
          placedAt: string;
          user: { fullName: string; email: string };
          shipment?: { trackingNumber?: string | null; partner?: string | null } | null;
        }>;
      }>(`/admin/orders?${qs.toString()}`);
    },
  });

  const updateStatus = async (orderId: string, status: string) => {
    try {
      await apiRequest(`/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast.success(`Order updated to ${status}`);
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Invalid status transition');
    }
  };

  const assignShipping = async (orderId: string) => {
    try {
      const res = await apiRequest<{ trackingNumber: string }>(`/admin/orders/${orderId}/shipping`, {
        method: 'POST',
        body: JSON.stringify({ partner: 'SHIPROCKET' }),
      });
      toast.success(`Shipment assigned: ${res.trackingNumber}`);
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to assign shipping');
    }
  };

  return (
    <AdminShell title="Order Management">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-3">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Order ID, customer name, email..."
            className="max-w-xs"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-input bg-card px-3 text-sm"
          >
            <option value="">All Statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>

        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Order ID</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Transition Status</th>
                  <th className="px-4 py-3 text-right">Shipping</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {(data?.items ?? []).map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold">{o.orderNumber}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(o.placedAt).toLocaleDateString('en-IN')}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{o.user.fullName}</p>
                      <p className="text-xs text-muted-foreground">{o.user.email}</p>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold">{formatCurrency(o.totalAmount)}</td>
                    <td className="px-4 py-3">
                      <Badge>{o.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) updateStatus(o.id, e.target.value);
                          e.target.value = '';
                        }}
                        className="h-8 rounded-md border border-input bg-card px-2 text-xs"
                      >
                        <option value="">Move to...</option>
                        {ORDER_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {o.shipment?.trackingNumber ? (
                        <span className="font-mono text-xs text-emerald-600">
                          {o.shipment.trackingNumber}
                        </span>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => assignShipping(o.id)}>
                          <Truck className="h-3.5 w-3.5" /> Assign AWB
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
