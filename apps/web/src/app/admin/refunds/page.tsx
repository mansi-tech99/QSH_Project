'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiRequest, ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';

export default function AdminRefundsPage() {
  const queryClient = useQueryClient();

  const { data: returns } = useQuery({
    queryKey: ['admin-returns'],
    queryFn: () =>
      apiRequest<{
        items: Array<{
          id: string;
          returnNumber: string;
          reason: string;
          status: string;
          order: { id: string; orderNumber: string; totalAmount: number | string };
          user: { fullName: string; email: string };
          refund?: { id: string } | null;
        }>;
      }>('/admin/returns'),
  });

  const { data: refunds } = useQuery({
    queryKey: ['admin-refunds'],
    queryFn: () =>
      apiRequest<{
        items: Array<{
          id: string;
          amount: number | string;
          status: string;
          gatewayRefundId?: string | null;
          reason: string;
          order: { orderNumber: string };
        }>;
      }>('/admin/refunds'),
  });

  const updateReturn = async (id: string, status: string) => {
    try {
      await apiRequest(`/admin/returns/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast.success(`Return marked ${status}`);
      queryClient.invalidateQueries({ queryKey: ['admin-returns'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Update failed');
    }
  };

  const processRefund = async (orderId: string, returnRequestId: string) => {
    try {
      await apiRequest('/admin/refunds', {
        method: 'POST',
        body: JSON.stringify({
          orderId,
          returnRequestId,
          reason: 'Approved customer return refund',
        }),
      });
      toast.success('Refund processed');
      queryClient.invalidateQueries({ queryKey: ['admin-returns'] });
      queryClient.invalidateQueries({ queryKey: ['admin-refunds'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Refund failed');
    }
  };

  return (
    <AdminShell title="Returns & Refund Management">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Customer Return Requests</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Return #</th>
                  <th className="px-4 py-3">Order / Customer</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {(returns?.items ?? []).map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{r.returnNumber}</td>
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs">{r.order.orderNumber}</p>
                      <p className="text-xs text-muted-foreground">{r.user.fullName}</p>
                    </td>
                    <td className="px-4 py-3">{r.reason}</td>
                    <td className="px-4 py-3">
                      <Badge>{r.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {r.status === 'REQUESTED' && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => updateReturn(r.id, 'APPROVED')}>
                            Approve
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => updateReturn(r.id, 'REJECTED')}>
                            Reject
                          </Button>
                        </>
                      )}
                      {r.status === 'APPROVED' && (
                        <Button size="sm" variant="outline" onClick={() => updateReturn(r.id, 'RECEIVED')}>
                          Mark Received & Restock
                        </Button>
                      )}
                      {(r.status === 'RECEIVED' || r.status === 'APPROVED') && !r.refund && (
                        <Button size="sm" variant="accent" onClick={() => processRefund(r.order.id, r.id)}>
                          Issue Refund
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Processed Refunds Ledger</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {(refunds?.items ?? []).length === 0 ? (
              <p className="text-muted-foreground">No refunds issued yet.</p>
            ) : (
              refunds!.items.map((rf) => (
                <div key={rf.id} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="font-mono font-semibold">{rf.order.orderNumber}</p>
                    <p className="text-xs text-muted-foreground">
                      {rf.reason} • {rf.gatewayRefundId}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-bold">{formatCurrency(rf.amount)}</p>
                    <Badge variant="success">{rf.status}</Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
