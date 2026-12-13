'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiError } from '@/lib/api-client';

export default function AdminSettingsPage() {
  const queryClient = useQueryClient();

  const { data: storefront } = useQuery({
    queryKey: ['admin-storefront-settings'],
    queryFn: () =>
      apiRequest<{
        config: Record<string, unknown>;
        banners: Array<{ id: string; title: string; subtitle?: string; imageUrl: string; linkUrl?: string }>;
      }>('/settings/storefront'),
  });

  const { data: health } = useQuery({
    queryKey: ['system-health'],
    queryFn: () =>
      apiRequest<{
        integrations: Array<{ service: string; mode: 'live' | 'sandbox'; configured: boolean; details?: string }>;
      }>('/health'),
  });

  const [cfg, setCfg] = useState({
    companyName: 'Quick Solution Hub LLP',
    storeName: 'QSH Store',
    supportEmail: 'support@quicksolutionhub.in',
    supportPhone: '+91 80 4123 9900',
    announcementText: '',
    freeShippingThreshold: 999,
    standardShippingCharge: 79,
    returnEligibilityDays: 7,
    autoRestoreStockOnCancel: true,
    autoRestoreStockOnReturn: true,
  });

  const [newBanner, setNewBanner] = useState({
    title: '',
    subtitle: '',
    imageUrl: '',
    linkUrl: '/products',
    ctaLabel: 'Shop Now',
  });

  useEffect(() => {
    if (storefront?.config) {
      setCfg((prev) => ({ ...prev, ...(storefront.config as typeof prev) }));
    }
  }, [storefront]);

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/settings/store_config', {
        method: 'PATCH',
        body: JSON.stringify({ value: cfg }),
      });
      toast.success('Store settings saved');
      queryClient.invalidateQueries({ queryKey: ['admin-storefront-settings'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save settings');
    }
  };

  const addBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/admin/settings/banners', {
      method: 'POST',
      body: JSON.stringify(newBanner),
    });
    setNewBanner({ title: '', subtitle: '', imageUrl: '', linkUrl: '/products', ctaLabel: 'Shop Now' });
    queryClient.invalidateQueries({ queryKey: ['admin-storefront-settings'] });
    toast.success('Promotional banner added');
  };

  const deleteBanner = async (id: string) => {
    await apiRequest(`/admin/settings/banners/${id}`, { method: 'DELETE' });
    queryClient.invalidateQueries({ queryKey: ['admin-storefront-settings'] });
    toast.info('Banner removed');
  };

  return (
    <AdminShell title="Website & Business Settings">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Storefront, Shipping & Return Rules</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveConfig} className="space-y-3">
              <Input
                placeholder="Store Name"
                value={cfg.storeName}
                onChange={(e) => setCfg({ ...cfg, storeName: e.target.value })}
              />
              <Input
                placeholder="Company Legal Name"
                value={cfg.companyName}
                onChange={(e) => setCfg({ ...cfg, companyName: e.target.value })}
              />
              <Input
                placeholder="Announcement Bar Text"
                value={cfg.announcementText}
                onChange={(e) => setCfg({ ...cfg, announcementText: e.target.value })}
              />
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] text-muted-foreground">Free Ship Min ₹</label>
                  <Input
                    type="number"
                    value={cfg.freeShippingThreshold}
                    onChange={(e) => setCfg({ ...cfg, freeShippingThreshold: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">Shipping Fee ₹</label>
                  <Input
                    type="number"
                    value={cfg.standardShippingCharge}
                    onChange={(e) => setCfg({ ...cfg, standardShippingCharge: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">Return Window (Days)</label>
                  <Input
                    type="number"
                    value={cfg.returnEligibilityDays}
                    onChange={(e) => setCfg({ ...cfg, returnEligibilityDays: Number(e.target.value) })}
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={cfg.autoRestoreStockOnCancel}
                  onChange={(e) => setCfg({ ...cfg, autoRestoreStockOnCancel: e.target.checked })}
                />
                Automatically restore stock on order cancellation
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={cfg.autoRestoreStockOnReturn}
                  onChange={(e) => setCfg({ ...cfg, autoRestoreStockOnReturn: e.target.checked })}
                />
                Automatically restore stock on approved return receipt
              </label>
              <Button type="submit" variant="accent">
                Save Configuration
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">External Integrations Status (Live vs Sandbox)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {(health?.integrations ?? []).map((int) => (
              <div key={int.service} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-semibold">{int.service}</p>
                  {int.details && <p className="text-xs text-muted-foreground">{int.details}</p>}
                </div>
                <Badge variant={int.mode === 'live' ? 'success' : 'warning'}>
                  {int.mode.toUpperCase()}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Homepage Promotional Banners</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={addBanner} className="grid gap-3 sm:grid-cols-4">
              <Input
                placeholder="Banner Title"
                value={newBanner.title}
                onChange={(e) => setNewBanner({ ...newBanner, title: e.target.value })}
                required
              />
              <Input
                placeholder="Subtitle"
                value={newBanner.subtitle}
                onChange={(e) => setNewBanner({ ...newBanner, subtitle: e.target.value })}
              />
              <Input
                placeholder="Image URL"
                value={newBanner.imageUrl}
                onChange={(e) => setNewBanner({ ...newBanner, imageUrl: e.target.value })}
                required
              />
              <Button type="submit" variant="accent">
                <Plus className="h-4 w-4" /> Add Banner
              </Button>
            </form>

            <div className="space-y-2">
              {(storefront?.banners ?? []).map((b) => (
                <div key={b.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div>
                    <p className="font-semibold">{b.title}</p>
                    <p className="text-xs text-muted-foreground">{b.subtitle}</p>
                  </div>
                  <Button size="icon" variant="ghost" onClick={() => deleteBanner(b.id)}>
                    <Trash2 className="h-4 w-4 text-rose-500" />
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
