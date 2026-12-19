'use client';

import { Lock, ShieldCheck, XCircle } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiRequest, ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayFailureResponse {
  error?: { description?: string; reason?: string };
}

interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: 'INR';
  name: string;
  description: string;
  order_id: string;
  prefill: { name?: string; email?: string; contact?: string };
  notes: { orderNumber: string };
  theme: { color: string };
  handler: (response: RazorpaySuccessResponse) => void | Promise<void>;
  modal: { ondismiss: () => void };
}

interface RazorpayCheckout {
  open(): void;
  on(event: 'payment.failed', handler: (response: RazorpayFailureResponse) => void): void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayCheckout;
  }
}

let razorpayScriptPromise: Promise<boolean> | null = null;

function loadRazorpayCheckout() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise<boolean>((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => {
      const loaded = Boolean(window.Razorpay);
      if (!loaded) razorpayScriptPromise = null;
      resolve(loaded);
    };
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

function PaymentProcessingInner() {
  const router = useRouter();
  const params = useSearchParams();
  const user = useAuthStore((state) => state.user);
  const orderId = params.get('orderId') || '';
  const orderNumber = params.get('orderNumber') || '';
  const gatewayOrderId = params.get('gatewayOrderId') || '';
  const keyId = params.get('keyId') || '';
  const amountPaise = Number(params.get('amountPaise') || 0);
  const amount = Number(params.get('amount') || 0);
  const method = params.get('method') || 'UPI';
  const mode = params.get('mode') || 'sandbox';

  const [processing, setProcessing] = useState(false);

  const handleLivePayment = async () => {
    setProcessing(true);
    try {
      const loaded = await loadRazorpayCheckout();
      if (!loaded || !window.Razorpay) {
        throw new Error('Razorpay Checkout could not be loaded. Check your connection and retry.');
      }
      if (!keyId || !gatewayOrderId || !amountPaise) {
        throw new Error('Payment session is incomplete. Please return to checkout and try again.');
      }

      const checkout = new window.Razorpay({
        key: keyId,
        amount: amountPaise,
        currency: 'INR',
        name: 'QSH Store',
        description: `Order ${orderNumber}`,
        order_id: gatewayOrderId,
        prefill: {
          name: user?.fullName,
          email: user?.email,
          contact: user?.mobile ?? undefined,
        },
        notes: { orderNumber },
        theme: { color: '#0ea5e9' },
        handler: async (response) => {
          try {
            await apiRequest('/payments/verify', {
              method: 'POST',
              body: JSON.stringify({
                orderId,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });
            toast.success('Payment verified and confirmed!');
            router.push(
              `/payment/success?orderNumber=${encodeURIComponent(orderNumber)}&txId=${encodeURIComponent(response.razorpay_payment_id)}&method=${encodeURIComponent(method)}`,
            );
          } catch (err) {
            const reason =
              err instanceof ApiError ? err.message : 'Payment verification could not be completed';
            router.push(
              `/payment/failed?orderNumber=${encodeURIComponent(orderNumber)}&reason=${encodeURIComponent(reason)}`,
            );
          } finally {
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: () => {
            setProcessing(false);
            toast.info('Payment was not completed. You can try again.');
          },
        },
      });

      checkout.on('payment.failed', async ({ error }) => {
        const reason = error?.description || error?.reason || 'Razorpay could not complete payment';
        try {
          await apiRequest('/payments/fail', {
            method: 'POST',
            body: JSON.stringify({ orderId, reason }),
          });
        } catch (err) {
          toast.error(
            err instanceof ApiError ? err.message : 'Could not save the payment failure status',
          );
        }
        setProcessing(false);
        router.push(
          `/payment/failed?orderNumber=${encodeURIComponent(orderNumber)}&reason=${encodeURIComponent(reason)}`,
        );
      });

      checkout.open();
    } catch (err) {
      setProcessing(false);
      toast.error(err instanceof Error ? err.message : 'Unable to open Razorpay Checkout');
    }
  };

  const handleSandboxSuccess = async () => {
    if (mode !== 'sandbox') return;
    setProcessing(true);
    try {
      const paymentId = `pay_sandbox_${Date.now()}`;
      const signRes = await apiRequest<{ signature: string }>('/payments/sandbox-simulate-sign', {
        method: 'POST',
        body: JSON.stringify({ razorpayOrderId: gatewayOrderId, razorpayPaymentId: paymentId }),
      });

      await apiRequest('/payments/verify', {
        method: 'POST',
        body: JSON.stringify({
          orderId,
          razorpayOrderId: gatewayOrderId,
          razorpayPaymentId: paymentId,
          razorpaySignature: signRes.signature,
        }),
      });

      toast.success('Payment verified and confirmed!');
      router.push(
        `/payment/success?orderNumber=${encodeURIComponent(orderNumber)}&txId=${encodeURIComponent(paymentId)}&method=${encodeURIComponent(method)}`,
      );
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Payment verification failed';
      try {
        await apiRequest('/payments/fail', {
          method: 'POST',
          body: JSON.stringify({ orderId, reason: msg }),
        });
      } catch (failureErr) {
        toast.error(
          failureErr instanceof ApiError
            ? failureErr.message
            : 'Could not save the payment failure status',
        );
      }
      router.push(
        `/payment/failed?orderNumber=${encodeURIComponent(orderNumber)}&reason=${encodeURIComponent(msg)}`,
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleSimulateFailure = async () => {
    if (mode !== 'sandbox') return;
    setProcessing(true);
    try {
      await apiRequest('/payments/fail', {
        method: 'POST',
        body: JSON.stringify({ orderId, reason: 'Customer cancelled or bank declined in test mode' }),
      });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not record the payment failure');
    } finally {
      setProcessing(false);
      router.push(
        `/payment/failed?orderNumber=${encodeURIComponent(orderNumber)}&reason=${encodeURIComponent('Payment cancelled or declined at gateway')}`,
      );
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <Badge variant="warning">{mode === 'live' ? 'RAZORPAY LIVE' : 'RAZORPAY TEST SANDBOX'}</Badge>
            <span className="font-mono text-xs text-muted-foreground">{orderNumber}</span>
          </div>
          <CardTitle className="pt-2 text-2xl">Complete Your Payment</CardTitle>
          <CardDescription>
            Method: <strong>{method}</strong> • Gateway Order:{' '}
            <span className="font-mono text-xs">{gatewayOrderId}</span>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="rounded-xl bg-secondary/50 p-4 text-center">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Amount Payable</p>
            <p className="mt-1 font-mono text-3xl font-bold">{formatCurrency(amount)}</p>
          </div>

          <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3 text-xs text-muted-foreground">
            <p className="flex items-center gap-1.5 font-semibold text-foreground">
              <ShieldCheck className="h-4 w-4 text-sky-600" />
              Backend HMAC Signature Verification Active
            </p>
            <p className="mt-1">
              Orders are confirmed only after the backend verifies the Razorpay cryptographic
              signature and records the transaction.
            </p>
          </div>

          <div className="grid gap-3">
            <Button
              size="lg"
              variant="accent"
              isLoading={processing}
              onClick={mode === 'live' ? handleLivePayment : handleSandboxSuccess}
            >
              <Lock className="h-4 w-4" />
              {mode === 'live'
                ? `Pay securely with Razorpay (${formatCurrency(amount)})`
                : `Authorize & Verify Payment (${formatCurrency(amount)})`}
            </Button>
            {mode === 'sandbox' && (
              <Button
                size="lg"
                variant="outline"
                disabled={processing}
                onClick={handleSimulateFailure}
              >
                <XCircle className="h-4 w-4 text-rose-500" />
                Simulate Payment Failure
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function PaymentProcessingPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center text-sm">Loading gateway...</div>}>
      <PaymentProcessingInner />
    </Suspense>
  );
}
