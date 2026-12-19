'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CreditCard, KeyRound, MapPin, Plus, Trash2, User as UserIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { apiRequest, ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';

export default function MyAccountPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const { data: profile } = useQuery({
    queryKey: ['my-account'],
    queryFn: () =>
      apiRequest<{
        fullName: string;
        email: string;
        mobile?: string | null;
        mobileVerifiedAt?: string | null;
        customerProfile?: {
          notifyEmail: boolean;
          notifySms: boolean;
          notifyWhatsapp: boolean;
          notifyPush: boolean;
          notifyPromotions: boolean;
        } | null;
      }>('/users/me'),
    enabled: Boolean(user),
  });

  const { data: addresses } = useQuery({
    queryKey: ['my-addresses'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: string;
          fullName: string;
          mobile: string;
          addressLine1: string;
          city: string;
          state: string;
          postalCode: string;
          addressType: string;
          isDefault: boolean;
        }>
      >('/users/me/addresses'),
    enabled: Boolean(user),
  });

  const { data: payments } = useQuery({
    queryKey: ['my-payments'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: string;
          method: string;
          status: string;
          amount: number | string;
          gatewayPaymentId?: string | null;
          createdAt: string;
          order: { orderNumber: string };
        }>
      >('/payments/me'),
    enabled: Boolean(user),
  });

  const { data: notifications } = useQuery({
    queryKey: ['my-notifications'],
    queryFn: () =>
      apiRequest<Array<{ id: string; title: string; message: string; readAt?: string | null; createdAt: string }>>(
        '/notifications',
      ),
    enabled: Boolean(user),
  });

  const [fullNameInput, setFullNameInput] = useState('');
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [newAddress, setNewAddress] = useState({
    fullName: '',
    mobile: '',
    addressLine1: '',
    city: '',
    state: '',
    postalCode: '',
  });
  const [showAddrForm, setShowAddrForm] = useState(false);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <UserIcon className="mx-auto h-12 w-12 text-muted-foreground" />
        <h1 className="mt-4 font-display text-2xl font-bold">Sign in to view your account</h1>
        <Link href="/login">
          <Button variant="accent" className="mt-6">
            Sign In
          </Button>
        </Link>
      </div>
    );
  }

  const updateName = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/users/me', {
        method: 'PATCH',
        body: JSON.stringify({ fullName: fullNameInput || profile?.fullName }),
      });
      toast.success('Profile updated');
      queryClient.invalidateQueries({ queryKey: ['my-account'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Update failed');
    }
  };

  const togglePref = async (key: string, value: boolean) => {
    await apiRequest('/users/me', {
      method: 'PATCH',
      body: JSON.stringify({ [key]: value }),
    });
    queryClient.invalidateQueries({ queryKey: ['my-account'] });
    toast.success('Notification preference saved');
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/users/me/change-password', {
        method: 'POST',
        body: JSON.stringify(passwords),
      });
      setPasswords({ currentPassword: '', newPassword: '' });
      toast.success('Password updated');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to change password');
    }
  };

  const addAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/users/me/addresses', {
        method: 'POST',
        body: JSON.stringify(newAddress),
      });
      setShowAddrForm(false);
      setNewAddress({ fullName: '', mobile: '', addressLine1: '', city: '', state: '', postalCode: '' });
      queryClient.invalidateQueries({ queryKey: ['my-addresses'] });
      toast.success('Address saved');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Invalid address');
    }
  };

  const setDefaultAddr = async (id: string) => {
    await apiRequest(`/users/me/addresses/${id}/default`, { method: 'PATCH' });
    queryClient.invalidateQueries({ queryKey: ['my-addresses'] });
    toast.success('Default address updated');
  };

  const deleteAddr = async (id: string) => {
    await apiRequest(`/users/me/addresses/${id}`, { method: 'DELETE' });
    queryClient.invalidateQueries({ queryKey: ['my-addresses'] });
    toast.info('Address deleted');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">My Account</h1>
          <p className="text-sm text-muted-foreground">
            Manage your profile, saved addresses, notification preferences, and payments.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/orders">
            <Button variant="outline" size="sm">
              My Orders
            </Button>
          </Link>
          <Link href="/returns">
            <Button variant="outline" size="sm">
              Returns & Refunds
            </Button>
          </Link>
          <Link href="/reviews">
            <Button variant="outline" size="sm">
              My Reviews
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Profile Details */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserIcon className="h-4 w-4 text-sky-600" />
              Personal Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={updateName} className="space-y-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Full Name</label>
                <Input
                  defaultValue={profile?.fullName || user.fullName}
                  onChange={(e) => setFullNameInput(e.target.value)}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2 text-sm">
                <div>
                  <span className="text-xs text-muted-foreground">Email</span>
                  <p className="font-medium">{profile?.email || user.email}</p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Mobile</span>
                  <p className="font-medium">
                    {profile?.mobile || 'Not set'}{' '}
                    {profile?.mobileVerifiedAt && <Badge variant="success">Verified</Badge>}
                  </p>
                </div>
              </div>
              <Button type="submit" variant="accent" size="sm">
                Save Profile
              </Button>
            </form>

            {profile?.customerProfile && (
              <div className="border-t border-border/70 pt-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Notification Preferences
                </p>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  {[
                    ['notifyEmail', 'Email Updates'],
                    ['notifySms', 'SMS Alerts'],
                    ['notifyWhatsapp', 'WhatsApp Updates'],
                    ['notifyPromotions', 'Offer Alerts'],
                  ].map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(
                          profile.customerProfile?.[key as keyof typeof profile.customerProfile],
                        )}
                        onChange={(e) => togglePref(key, e.target.checked)}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Password Management */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-sky-600" />
              Password & Security
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={changePassword} className="space-y-3">
              <PasswordInput
                placeholder="Current Password"
                value={passwords.currentPassword}
                onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
                required
              />
              <PasswordInput
                placeholder="New Strong Password"
                value={passwords.newPassword}
                onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
                required
              />
              <Button type="submit" variant="outline" size="sm">
                Update Password
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Saved Addresses */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="h-4 w-4 text-sky-600" />
              Saved Delivery Addresses
            </CardTitle>
            <Button size="sm" variant="outline" onClick={() => setShowAddrForm((v) => !v)}>
              <Plus className="h-4 w-4" />
              Add Address
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {showAddrForm && (
              <form
                onSubmit={addAddress}
                className="grid gap-3 rounded-xl border border-border bg-secondary/30 p-4 sm:grid-cols-3"
              >
                <Input
                  placeholder="Recipient Name"
                  value={newAddress.fullName}
                  onChange={(e) => setNewAddress({ ...newAddress, fullName: e.target.value })}
                  required
                />
                <Input
                  placeholder="Mobile (10 digits)"
                  value={newAddress.mobile}
                  onChange={(e) => setNewAddress({ ...newAddress, mobile: e.target.value })}
                  required
                />
                <Input
                  placeholder="PIN Code"
                  value={newAddress.postalCode}
                  onChange={(e) => setNewAddress({ ...newAddress, postalCode: e.target.value })}
                  maxLength={6}
                  required
                />
                <Input
                  className="sm:col-span-2"
                  placeholder="Street / Flat / Building"
                  value={newAddress.addressLine1}
                  onChange={(e) => setNewAddress({ ...newAddress, addressLine1: e.target.value })}
                  required
                />
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    placeholder="City"
                    value={newAddress.city}
                    onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })}
                    required
                  />
                  <Input
                    placeholder="State"
                    value={newAddress.state}
                    onChange={(e) => setNewAddress({ ...newAddress, state: e.target.value })}
                    required
                  />
                </div>
                <Button type="submit" variant="accent" size="sm">
                  Save Address
                </Button>
              </form>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(addresses ?? []).map((a) => (
                <div key={a.id} className="rounded-xl border border-border p-4 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{a.fullName}</span>
                    {a.isDefault && <Badge variant="success">Default</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {a.addressLine1}, {a.city}, {a.state} - {a.postalCode}
                  </p>
                  <p className="mt-1 font-mono text-xs">{a.mobile}</p>
                  <div className="mt-3 flex gap-2">
                    {!a.isDefault && (
                      <Button size="sm" variant="outline" onClick={() => setDefaultAddr(a.id)}>
                        Set Default
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => deleteAddr(a.id)}>
                      <Trash2 className="h-4 w-4 text-rose-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Payment History */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CreditCard className="h-4 w-4 text-sky-600" />
              Payment History
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!payments || payments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
            ) : (
              payments.slice(0, 6).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-border/60 p-3 text-sm"
                >
                  <div>
                    <p className="font-mono font-semibold">{p.order.orderNumber}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.method} • {p.gatewayPaymentId || 'COD'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-bold">{formatCurrency(p.amount)}</p>
                    <Badge variant={p.status === 'CAPTURED' ? 'success' : 'outline'}>
                      {p.status}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Notifications */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="h-4 w-4 text-sky-600" />
              Recent Notifications
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!notifications || notifications.length === 0 ? (
              <p className="text-sm text-muted-foreground">You are all caught up.</p>
            ) : (
              notifications.slice(0, 6).map((n) => (
                <div key={n.id} className="rounded-lg border border-border/60 p-3 text-sm">
                  <p className="font-semibold">{n.title}</p>
                  <p className="text-xs text-muted-foreground">{n.message}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
