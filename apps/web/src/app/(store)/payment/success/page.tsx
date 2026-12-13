'use client';

import { CheckCircle2, Package } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

function SuccessInner() {
  const params = useSearchParams();
  const orderNumber = params.get('orderNumber') || '';
  const txId = params.get('txId');
  const method = params.get('method') || 'RAZORPAY';

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <Card>
        <CardContent className="p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold">Order Confirmed!</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Thank you for shopping with Quick Solution Hub LLP.
          </p>

          <div className="mt-6 space-y-2 rounded-xl border border-border bg-secondary/40 p-4 text-left text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Order Number</span>
              <span className="font-mono font-semibold">{orderNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Payment Method</span>
              <span className="font-medium">{method}</span>
            </div>
            {txId && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Transaction ID</span>
                <span className="font-mono text-xs">{txId}</span>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Link href={orderNumber ? `/orders/${orderNumber}/track` : '/orders'} className="flex-1">
              <Button variant="accent" className="w-full">
                <Package className="h-4 w-4" />
                Track Order
              </Button>
            </Link>
            <Link href="/products" className="flex-1">
              <Button variant="outline" className="w-full">
                Continue Shopping
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center">Loading...</div>}>
      <SuccessInner />
    </Suspense>
  );
}
