'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  CreditCard,
  MapPin,
  Plus,
  ShieldCheck,
  Tag,
  Truck,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { CartSummaryResponse } from '../cart/page';

interface AddressItem {
  id: string;
  fullName: string;
  mobile: string;
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  state: string;
  postalCode: string;
  addressType: string;
  isDefault: boolean;
}

interface CheckoutPreviewResponse {
  customer: { id: string; fullName: string; email: string; mobile?: string | null };
  addresses: AddressItem[];
  selectedAddress: AddressItem | null;
  summary: CartSummaryResponse;
  supportedPaymentMethods: Array<{ id: string; label: string; type: string }>;
}

export default function CheckoutPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('UPI');
  const [notes, setNotes] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [placing, setPlacing] = useState(false);

  // Add Address inline drawer
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [newAddr, setNewAddr] = useState({
    fullName: '',
    mobile: '',
    addressLine1: '',
    city: '',
    state: '',
    postalCode: '',
  });
  const [savingAddr, setSavingAddr] = useState(false);

  const { data: preview, isLoading } = useQuery({
    queryKey: ['checkout-preview', selectedAddressId],
    queryFn: () =>
      apiRequest<CheckoutPreviewResponse>(
        `/checkout/preview${selectedAddressId ? `?addressId=${selectedAddressId}` : ''}`,
      ),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold">Sign in to complete checkout</h1>
        <Button variant="accent" className="mt-5" onClick={() => router.push('/login')}>
          Sign In
        </Button>
      </div>
    );
  }

  if (isLoading || !preview) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="h-96 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  const activeAddressId = selectedAddressId || preview.selectedAddress?.id || '';

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAddr(true);
    try {
      const created = await apiRequest<AddressItem>('/users/me/addresses', {
        method: 'POST',
        body: JSON.stringify({ ...newAddr, isDefault: true }),
      });
      setSelectedAddressId(created.id);
      setShowNewAddress(false);
      setNewAddr({ fullName: '', mobile: '', addressLine1: '', city: '', state: '', postalCode: '' });
      queryClient.invalidateQueries({ queryKey: ['checkout-preview'] });
      toast.success('Delivery address saved');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save address');
    } finally {
      setSavingAddr(false);
    }
  };

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    try {
      await apiRequest('/cart/coupon', {
        method: 'POST',
        body: JSON.stringify({ code: couponCode.trim() }),
      });
      queryClient.invalidateQueries({ queryKey: ['checkout-preview'] });
      toast.success('Coupon applied');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Coupon invalid');
    }
  };

  const handlePlaceOrder = async () => {
    if (!activeAddressId) {
      toast.error('Please select or add a delivery address');
      return;
    }
    setPlacing(true);
    try {
      const idempotencyKey = `chk_${user.id}_${Date.now()}`;
      const res = await apiRequest<{
        order: { id: string; orderNumber: string; totalAmount: number };
        paymentSession: {
          mode: 'live' | 'sandbox';
          cod?: boolean;
          gatewayOrderId?: string;
          amountPaise?: number;
          keyId?: string;
          payment?: { id: string };
        };
      }>('/checkout/place-order', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          addressId: activeAddressId,
          paymentMethod,
          notes: notes || undefined,
        }),
      });

      if (res.paymentSession.cod) {
        toast.success(`Order ${res.order.orderNumber} placed (Cash on Delivery)`);
        router.push(
          `/payment/success?orderNumber=${encodeURIComponent(res.order.orderNumber)}&method=COD`,
        );
        return;
      }

      // Redirect to payment processing page with gateway order parameters
      const qs = new URLSearchParams({
        orderId: res.order.id,
        orderNumber: res.order.orderNumber,
        gatewayOrderId: res.paymentSession.gatewayOrderId || '',
        keyId: res.paymentSession.keyId || '',
        amountPaise: String(
          res.paymentSession.amountPaise ?? Math.round(Number(res.order.totalAmount) * 100),
        ),
        amount: String(res.order.totalAmount),
        method: paymentMethod,
        mode: res.paymentSession.mode,
      });
      router.push(`/payment/processing?${qs.toString()}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to place order');
    } finally {
      setPlacing(false);
    }
  };

  const { summary } = preview;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold tracking-tight">Secure Checkout</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Complete your order with server-verified pricing, GST breakdown, and Razorpay protection.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Step 1: Customer Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                1. Customer Information
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              <p className="font-semibold">{preview.customer.fullName}</p>
              <p className="text-muted-foreground">
                {preview.customer.email} {preview.customer.mobile ? `• ${preview.customer.mobile}` : ''}
              </p>
            </CardContent>
          </Card>

          {/* Step 2: Delivery Address */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <MapPin className="h-5 w-5 text-sky-600" />
                2. Delivery Address
              </CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowNewAddress((v) => !v)}
              >
                <Plus className="h-4 w-4" />
                Add Address
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {showNewAddress && (
                <form
                  onSubmit={handleSaveAddress}
                  className="grid gap-3 rounded-xl border border-border bg-secondary/30 p-4 sm:grid-cols-2"
                >
                  <Input
                    placeholder="Recipient Full Name"
                    value={newAddr.fullName}
                    onChange={(e) => setNewAddr({ ...newAddr, fullName: e.target.value })}
                    required
                  />
                  <Input
                    placeholder="10-digit Mobile"
                    value={newAddr.mobile}
                    onChange={(e) => setNewAddr({ ...newAddr, mobile: e.target.value })}
                    required
                  />
                  <Input
                    className="sm:col-span-2"
                    placeholder="House / Flat / Street Address"
                    value={newAddr.addressLine1}
                    onChange={(e) => setNewAddr({ ...newAddr, addressLine1: e.target.value })}
                    required
                  />
                  <Input
                    placeholder="City"
                    value={newAddr.city}
                    onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                    required
                  />
                  <Input
                    placeholder="State"
                    value={newAddr.state}
                    onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })}
                    required
                  />
                  <Input
                    placeholder="6-digit PIN Code"
                    value={newAddr.postalCode}
                    onChange={(e) => setNewAddr({ ...newAddr, postalCode: e.target.value })}
                    maxLength={6}
                    required
                  />
                  <Button type="submit" variant="accent" isLoading={savingAddr}>
                    Save Address
                  </Button>
                </form>
              )}

              {preview.addresses.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No saved addresses yet. Add a delivery address above.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {preview.addresses.map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => setSelectedAddressId(addr.id)}
                      className={`rounded-xl border p-4 text-left transition ${
                        activeAddressId === addr.id
                          ? 'border-sky-600 bg-sky-500/5 ring-1 ring-sky-600'
                          : 'border-border hover:bg-secondary/40'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{addr.fullName}</span>
                        <Badge variant="outline">{addr.addressType}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {addr.addressLine1}, {addr.city}, {addr.state} - {addr.postalCode}
                      </p>
                      <p className="mt-1 text-xs font-mono text-muted-foreground">{addr.mobile}</p>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Step 3 & 4: Product Summary & Quantity Verification */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Truck className="h-5 w-5 text-sky-600" />
                3. Product Summary & Quantity Verification ({summary.itemCount} items)
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border/70">
              {summary.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <div>
                    <p className="font-medium">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.variantName ? `${item.variantName} • ` : ''}Qty: {item.quantity} ×{' '}
                      {formatCurrency(item.unitPrice)}
                    </p>
                  </div>
                  <span className="font-mono font-semibold">{formatCurrency(item.lineTotal)}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Step 9: Payment Method */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CreditCard className="h-5 w-5 text-sky-600" />
                4. Select Payment Method
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {preview.supportedPaymentMethods.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id)}
                  className={`flex items-center justify-between rounded-xl border p-3.5 text-left text-sm font-medium transition ${
                    paymentMethod === m.id
                      ? 'border-sky-600 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                      : 'border-border hover:bg-secondary/40'
                  }`}
                >
                  <span>{m.label}</span>
                  <span className="text-xs uppercase text-muted-foreground">{m.type}</span>
                </button>
              ))}
              <div className="sm:col-span-2 pt-2">
                <Input
                  placeholder="Optional delivery instructions..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Sticky Order Totals (Steps 5, 6, 7, 8, 10) */}
        <Card className="h-fit sticky top-24">
          <CardHeader>
            <CardTitle>Final Payable Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="Coupon code"
                  className="pl-9 uppercase"
                />
              </div>
              <Button variant="secondary" onClick={handleApplyCoupon}>
                Apply
              </Button>
            </div>

            <div className="space-y-2 border-t border-border/70 pt-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Items Subtotal</span>
                <span className="font-mono">{formatCurrency(summary.subtotal)}</span>
              </div>
              {summary.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Coupon ({summary.couponCode})</span>
                  <span className="font-mono">-{formatCurrency(summary.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Delivery Charges</span>
                <span className="font-mono">
                  {summary.shippingCharge === 0 ? 'FREE' : formatCurrency(summary.shippingCharge)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tax Calculation (GST Included)</span>
                <span className="font-mono">{formatCurrency(summary.taxIncludedAmount)}</span>
              </div>
              <div className="flex justify-between border-t border-border/70 pt-3 text-lg font-bold">
                <span>Final Payable</span>
                <span className="font-mono">{formatCurrency(summary.totalPayable)}</span>
              </div>
            </div>

            <Button
              size="lg"
              variant="accent"
              className="w-full"
              isLoading={placing}
              disabled={summary.items.length === 0 || summary.hasStockIssues}
              onClick={handlePlaceOrder}
            >
              Place Order & Pay {formatCurrency(summary.totalPayable)}
            </Button>

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              No card numbers or CVV are ever stored by QSH Store.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
