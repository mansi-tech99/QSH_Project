'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiError } from '@/lib/api-client';

export default function AdminCustomersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');

  const { data } = useQuery({
    queryKey: ['admin-customers', search],
    queryFn: () =>
      apiRequest<{
        items: Array<{
          id: string;
          fullName: string;
          email: string;
          mobile?: string | null;
          status: string;
          createdAt: string;
          _count: { orders: number };
        }>;
      }>(`/admin/customers?limit=40${search ? `&search=${encodeURIComponent(search)}` : ''}`),
  });

  const toggleStatus = async (id: string, current: string) => {
    const next = current === 'ACTIVE' ? 'BLOCKED' : 'ACTIVE';
    try {
      await apiRequest(`/admin/customers/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      toast.success(`Customer marked ${next}`);
      queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Status update failed');
    }
  };

  return (
    <AdminShell title="Customer Management">
      <div className="space-y-4">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customers by name, email, or mobile..."
          className="max-w-sm"
        />

        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">Orders</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {(data?.items ?? []).map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{c.fullName}</p>
                      <p className="text-xs text-muted-foreground">{c.email}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{c.mobile || '-'}</td>
                    <td className="px-4 py-3 font-mono">{c._count.orders}</td>
                    <td className="px-4 py-3">
                      <Badge variant={c.status === 'ACTIVE' ? 'success' : 'danger'}>
                        {c.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        variant={c.status === 'ACTIVE' ? 'outline' : 'accent'}
                        onClick={() => toggleStatus(c.id, c.status)}
                      >
                        {c.status === 'ACTIVE' ? 'Block Account' : 'Activate'}
                      </Button>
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
