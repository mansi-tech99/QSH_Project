'use client';

import { AlertTriangle } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

function FailedInner() {
  const params = useSearchParams();
  const orderNumber = params.get('orderNumber');
  const reason = params.get('reason') || 'The payment could not be verified.';

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <Card>
        <CardContent className="p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/15 text-rose-600">
            <AlertTriangle className="h-8 w-8" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold">Payment Failed</h1>
          <p className="mt-2 text-sm text-muted-foreground">{reason}</p>
          {orderNumber && (
            <p className="mt-2 font-mono text-xs text-muted-foreground">
              Order Reference: {orderNumber}
            </p>
          )}
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Link href="/orders" className="flex-1">
              <Button variant="accent" className="w-full">
                View My Orders
              </Button>
            </Link>
            <Link href="/cart" className="flex-1">
              <Button variant="outline" className="w-full">
                Return to Cart
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function PaymentFailedPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center">Loading...</div>}>
      <FailedInner />
    </Suspense>
  );
}
