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

function PaymentProcessingInner() {
  const router = useRouter();
  const params = useSearchParams();
  const orderId = params.get('orderId') || '';
  const orderNumber = params.get('orderNumber') || '';
  const gatewayOrderId = params.get('gatewayOrderId') || '';
  const amount = Number(params.get('amount') || 0);
  const method = params.get('method') || 'UPI';
  const mode = params.get('mode') || 'sandbox';

  const [processing, setProcessing] = useState(false);

  const handleSandboxSuccess = async () => {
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
      router.push(
        `/payment/failed?orderNumber=${encodeURIComponent(orderNumber)}&reason=${encodeURIComponent(msg)}`,
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleSimulateFailure = async () => {
    setProcessing(true);
    try {
      await apiRequest('/payments/fail', {
        method: 'POST',
        body: JSON.stringify({ orderId, reason: 'Customer cancelled or bank declined in test mode' }),
      });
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
              onClick={handleSandboxSuccess}
            >
              <Lock className="h-4 w-4" />
              Authorize & Verify Payment ({formatCurrency(amount)})
            </Button>
            <Button
              size="lg"
              variant="outline"
              disabled={processing}
              onClick={handleSimulateFailure}
            >
              <XCircle className="h-4 w-4 text-rose-500" />
              Simulate Payment Failure
            </Button>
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
