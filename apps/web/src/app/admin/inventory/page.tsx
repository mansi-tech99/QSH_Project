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

interface InventoryRow {
  id: string;
  sku: string;
  availableQuantity: number;
  lowStockThreshold: number;
  product: { name: string; brand: string };
  variant?: { name: string } | null;
}

export default function AdminInventoryPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'low_stock' | 'out_of_stock'>('all');
  const [search, setSearch] = useState('');
  const [adjustQty, setAdjustQty] = useState<Record<string, string>>({});

  const { data } = useQuery({
    queryKey: ['admin-inventory', filter, search],
    queryFn: () =>
      apiRequest<{ items: InventoryRow[] }>(
        `/admin/inventory?limit=60&filter=${filter}${search ? `&search=${encodeURIComponent(search)}` : ''}`,
      ),
  });

  const adjust = async (
    id: string,
    movementType: 'STOCK_IN' | 'STOCK_OUT' | 'ADJUSTMENT',
  ) => {
    const qty = Number(adjustQty[id] || 0);
    if (!Number.isFinite(qty) || qty < 0) return;
    try {
      await apiRequest(`/admin/inventory/${id}/adjust`, {
        method: 'PATCH',
        body: JSON.stringify({
          movementType,
          quantity: qty,
          reason: `Admin ${movementType}`,
        }),
      });
      toast.success('Inventory updated');
      queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Stock adjustment failed');
    }
  };

  return (
    <AdminShell title="Inventory Management">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by SKU or product..."
            className="max-w-xs"
          />
          {(['all', 'low_stock', 'out_of_stock'] as const).map((f) => (
            <Button
              key={f}
              size="sm"
              variant={filter === f ? 'accent' : 'outline'}
              onClick={() => setFilter(f)}
            >
              {f.replace(/_/g, ' ').toUpperCase()}
            </Button>
          ))}
        </div>

        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Product / Variant</th>
                  <th className="px-4 py-3">Available</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Stock In / Out / Set</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {(data?.items ?? []).map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3 font-mono text-xs">{row.sku}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{row.product.name}</p>
                      {row.variant && (
                        <p className="text-xs text-muted-foreground">{row.variant.name}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold">{row.availableQuantity}</td>
                    <td className="px-4 py-3">
                      {row.availableQuantity <= 0 ? (
                        <Badge variant="danger">Out of Stock</Badge>
                      ) : row.availableQuantity <= row.lowStockThreshold ? (
                        <Badge variant="warning">Low Stock</Badge>
                      ) : (
                        <Badge variant="success">Healthy</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Input
                          type="number"
                          placeholder="Qty"
                          className="h-8 w-20"
                          value={adjustQty[row.id] ?? ''}
                          onChange={(e) =>
                            setAdjustQty((prev) => ({ ...prev, [row.id]: e.target.value }))
                          }
                        />
                        <Button size="sm" variant="outline" onClick={() => adjust(row.id, 'STOCK_IN')}>
                          +In
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => adjust(row.id, 'STOCK_OUT')}>
                          -Out
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => adjust(row.id, 'ADJUSTMENT')}>
                          Set
                        </Button>
                      </div>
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
