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

export default function AdminCouponsPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    code: '',
    description: '',
    discountType: 'PERCENTAGE',
    discountValue: '10',
    maxDiscount: '500',
    minOrderValue: '999',
    startDate: new Date().toISOString().slice(0, 10),
    expiryDate: '2027-12-31',
    usageLimit: '100',
  });
  const [creating, setCreating] = useState(false);

  const { data: coupons } = useQuery({
    queryKey: ['admin-coupons'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: string;
          code: string;
          discountType: string;
          discountValue: number | string;
          minOrderValue: number | string;
          expiryDate: string;
          usedCount: number;
          usageLimit?: number | null;
          isActive: boolean;
        }>
      >('/admin/coupons'),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await apiRequest('/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({
          code: form.code,
          description: form.description,
          discountType: form.discountType,
          discountValue: Number(form.discountValue),
          maxDiscount: form.maxDiscount ? Number(form.maxDiscount) : undefined,
          minOrderValue: Number(form.minOrderValue || 0),
          startDate: new Date(form.startDate).toISOString(),
          expiryDate: new Date(form.expiryDate).toISOString(),
          usageLimit: form.usageLimit ? Number(form.usageLimit) : undefined,
        }),
      });
      toast.success('Coupon created');
      setForm({ ...form, code: '', description: '' });
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Coupon creation failed');
    } finally {
      setCreating(false);
    }
  };

  const toggle = async (id: string, current: boolean) => {
    await apiRequest(`/admin/coupons/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !current }),
    });
    queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
  };

  const remove = async (id: string) => {
    await apiRequest(`/admin/coupons/${id}`, { method: 'DELETE' });
    queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
    toast.info('Coupon deleted');
  };

  return (
    <AdminShell title="Coupon & Discount Management">
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Create Promotional Coupon</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-3">
              <Input
                placeholder="Coupon Code (e.g. SAVE20)"
                className="uppercase"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                required
              />
              <Input
                placeholder="Description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
              <select
                value={form.discountType}
                onChange={(e) => setForm({ ...form, discountType: e.target.value })}
                className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
              >
                <option value="PERCENTAGE">Percentage (%)</option>
                <option value="FLAT">Flat Amount (₹)</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="number"
                  placeholder="Discount Value"
                  value={form.discountValue}
                  onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                  required
                />
                <Input
                  type="number"
                  placeholder="Max Discount ₹"
                  value={form.maxDiscount}
                  onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })}
                />
                <Input
                  type="number"
                  placeholder="Min Order ₹"
                  value={form.minOrderValue}
                  onChange={(e) => setForm({ ...form, minOrderValue: e.target.value })}
                />
                <Input
                  type="number"
                  placeholder="Usage Limit"
                  value={form.usageLimit}
                  onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
                />
                <Input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                />
                <Input
                  type="date"
                  value={form.expiryDate}
                  onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                />
              </div>
              <Button type="submit" variant="accent" className="w-full" isLoading={creating}>
                <Plus className="h-4 w-4" /> Create Coupon
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">Min Order</th>
                  <th className="px-4 py-3">Usage</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {(coupons ?? []).map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-mono font-bold">{c.code}</td>
                    <td className="px-4 py-3">
                      {c.discountType === 'PERCENTAGE'
                        ? `${c.discountValue}%`
                        : `₹${c.discountValue}`}
                    </td>
                    <td className="px-4 py-3 font-mono">₹{c.minOrderValue}</td>
                    <td className="px-4 py-3 font-mono">
                      {c.usedCount} / {c.usageLimit ?? '∞'}
                    </td>
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => toggle(c.id, c.isActive)}>
                        <Badge variant={c.isActive ? 'success' : 'outline'}>
                          {c.isActive ? 'Active' : 'Disabled'}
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
