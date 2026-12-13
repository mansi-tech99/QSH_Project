'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiError } from '@/lib/api-client';

interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  imageUrl?: string | null;
  isActive: boolean;
  parent?: { id: string; name: string } | null;
  _count: { products: number; children: number };
}

export default function AdminCategoriesPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [creating, setCreating] = useState(false);

  const { data: categories } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => apiRequest<AdminCategory[]>('/admin/categories'),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await apiRequest('/admin/categories', {
        method: 'POST',
        body: JSON.stringify({
          name,
          parentId: parentId || undefined,
          imageUrl: imageUrl || undefined,
        }),
      });
      setName('');
      setParentId('');
      setImageUrl('');
      toast.success('Category created');
      queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create category');
    } finally {
      setCreating(false);
    }
  };

  const toggleActive = async (cat: AdminCategory) => {
    await apiRequest(`/admin/categories/${cat.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !cat.isActive }),
    });
    queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
    toast.success('Category status updated');
  };

  const remove = async (id: string) => {
    await apiRequest(`/admin/categories/${id}`, { method: 'DELETE' });
    queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
    toast.info('Category removed');
  };

  return (
    <AdminShell title="Category Management">
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Add Category / Subcategory</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-3">
              <Input
                placeholder="Category Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <select
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
              >
                <option value="">Top-Level Category</option>
                {(categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    Subcategory of: {c.name}
                  </option>
                ))}
              </select>
              <Input
                placeholder="Category Image URL (optional)"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
              />
              <Button type="submit" variant="accent" className="w-full" isLoading={creating}>
                <Plus className="h-4 w-4" />
                Create Category
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Parent</th>
                  <th className="px-4 py-3">Products</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {(categories ?? []).map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{c.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">{c.slug}</p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{c.parent?.name || 'Root'}</td>
                    <td className="px-4 py-3 font-mono">{c._count.products}</td>
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => toggleActive(c)}>
                        <Badge variant={c.isActive ? 'success' : 'outline'}>
                          {c.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button size="icon" variant="ghost" onClick={() => remove(c.id)}>
                        <Trash2 className="h-4 w-4 text-rose-500" />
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
