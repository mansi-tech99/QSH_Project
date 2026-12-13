'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { AdminShell } from '@/components/admin/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { apiRequest } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';

export default function AdminPaymentsPage() {
  const [status, setStatus] = useState('');

  const { data } = useQuery({
    queryKey: ['admin-payments', status],
    queryFn: () =>
      apiRequest<{
        items: Array<{
          id: string;
          method: string;
          provider: string;
          status: string;
          amount: number | string;
          gatewayPaymentId?: string | null;
          failureReason?: string | null;
          createdAt: string;
          order: { orderNumber: string; user: { fullName: string; email: string } };
        }>;
      }>(`/admin/payments?limit=50${status ? `&status=${status}` : ''}`),
  });

  return (
    <AdminShell title="Payment Management">
      <div className="space-y-4">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-10 rounded-lg border border-input bg-card px-3 text-sm"
        >
          <option value="">All Payment Statuses</option>
          <option value="CAPTURED">Captured</option>
          <option value="PENDING">Pending</option>
          <option value="FAILED">Failed</option>
          <option value="REFUNDED">Refunded</option>
        </select>

        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Order Ref</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Method / Provider</th>
                  <th className="px-4 py-3">Gateway Tx ID</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {(data?.items ?? []).map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{p.order.orderNumber}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{p.order.user.fullName}</p>
                      <p className="text-xs text-muted-foreground">{p.order.user.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      {p.method} ({p.provider})
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {p.gatewayPaymentId || p.failureReason || '-'}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold">{formatCurrency(p.amount)}</td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          p.status === 'CAPTURED'
                            ? 'success'
                            : p.status === 'FAILED'
                              ? 'danger'
                              : 'outline'
                        }
                      >
                        {p.status}
                      </Badge>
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
