'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit, Plus, Search, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';

interface AdminProductRow {
  id: string;
  name: string;
  sku: string;
  brand: string;
  sellingPrice: number | string;
  mrp: number | string;
  totalStock: number;
  isPublished: boolean;
  category: { name: string };
}

export default function AdminProductsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-products', search],
    queryFn: () =>
      apiRequest<{ items: AdminProductRow[] }>(
        `/admin/products?limit=50${search ? `&q=${encodeURIComponent(search)}` : ''}`,
      ),
  });

  const togglePublish = async (id: string, current: boolean) => {
    try {
      await apiRequest(`/admin/products/${id}/publish`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: !current }),
      });
      toast.success(current ? 'Product unpublished' : 'Product published');
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Update failed');
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      await apiRequest(`/admin/products/${id}`, { method: 'DELETE' });
      toast.success('Product deleted');
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Delete failed');
    }
  };

  return (
    <AdminShell
      title="Product Management"
      actions={
        <Link href="/admin/products/new">
          <Button size="sm" variant="accent">
            <Plus className="h-4 w-4" />
            Add Product
          </Button>
        </Link>
      }
    >
      <div className="space-y-4">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name, SKU, brand..."
            className="pl-9"
          />
        </div>

        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Price / MRP</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                      Loading products...
                    </td>
                  </tr>
                ) : (data?.items ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                      No products found.
                    </td>
                  </tr>
                ) : (
                  data!.items.map((p) => (
                    <tr key={p.id} className="hover:bg-secondary/20">
                      <td className="px-4 py-3">
                        <p className="font-semibold">{p.name}</p>
                        <p className="text-xs text-muted-foreground">{p.brand}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{p.sku}</td>
                      <td className="px-4 py-3">{p.category.name}</td>
                      <td className="px-4 py-3 font-mono">
                        {formatCurrency(p.sellingPrice)}{' '}
                        <span className="text-xs text-muted-foreground line-through">
                          {formatCurrency(p.mrp)}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono">{p.totalStock}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => togglePublish(p.id, p.isPublished)}
                        >
                          <Badge variant={p.isPublished ? 'success' : 'outline'}>
                            {p.isPublished ? 'Published' : 'Draft'}
                          </Badge>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          <Link href={`/admin/products/${p.id}/edit`}>
                            <Button size="icon" variant="ghost" aria-label="Edit">
                              <Edit className="h-4 w-4" />
                            </Button>
                          </Link>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => deleteProduct(p.id)}
                            aria-label="Delete"
                          >
                            <Trash2 className="h-4 w-4 text-rose-500" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
