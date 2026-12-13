'use client';

import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, MapPin, Package, Truck } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';

const PIPELINE_STEPS = [
  'ORDER_PLACED',
  'PAYMENT_CONFIRMED',
  'PROCESSING',
  'PACKED',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export default function OrderTrackingPage() {
  const { id } = useParams<{ id: string }>();

  const { data: order, isLoading } = useQuery({
    queryKey: ['order-detail', id],
    queryFn: () =>
      apiRequest<{
        id: string;
        orderNumber: string;
        status: string;
        placedAt: string;
        totalAmount: number | string;
        subtotalAmount: number | string;
        discountAmount: number | string;
        taxAmount: number | string;
        shippingCharge: number | string;
        paymentMethod: string;
        shippingAddressSnap: Record<string, string>;
        items: Array<{
          id: string;
          productNameSnap: string;
          variantSnap?: string | null;
          skuSnap: string;
          quantity: number;
          lineTotal: number | string;
        }>;
        statusHistory: Array<{ id: string; status: string; note?: string | null; createdAt: string }>;
        shipment?: {
          partner: string;
          courierName?: string | null;
          trackingNumber?: string | null;
          estimatedDeliveryDate?: string | null;
          isSimulated: boolean;
          trackingHistory: Array<{
            status: string;
            location: string;
            description: string;
            timestamp: string;
          }>;
        } | null;
      }>(`/orders/${id}`),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="h-80 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold">Order not found</h1>
        <Link href="/orders">
          <Button className="mt-4">Back to My Orders</Button>
        </Link>
      </div>
    );
  }

  const currentIdx = PIPELINE_STEPS.indexOf(order.status);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-muted-foreground">ORDER TRACKING & DETAILS</p>
          <h1 className="font-display text-3xl font-bold">{order.orderNumber}</h1>
        </div>
        <Badge variant={order.status === 'DELIVERED' ? 'success' : 'default'}>
          {order.status.replace(/_/g, ' ')}
        </Badge>
      </div>

      {/* Professional Order Timeline */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Order Fulfillment Timeline</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-7">
            {PIPELINE_STEPS.map((step, idx) => {
              const reached = currentIdx >= idx;
              return (
                <div
                  key={step}
                  className={`flex flex-col items-center rounded-xl border p-3 text-center ${
                    reached
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-border/60 text-muted-foreground opacity-60'
                  }`}
                >
                  {reached ? <CheckCircle2 className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
                  <span className="mt-2 text-[11px] font-semibold leading-tight">
                    {step.replace(/_/g, ' ')}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-6 space-y-2 border-t border-border/70 pt-4">
            {order.statusHistory.map((h) => (
              <div key={h.id} className="flex items-start justify-between text-xs">
                <div>
                  <span className="font-semibold">{h.status.replace(/_/g, ' ')}</span>
                  {h.note && <span className="ml-2 text-muted-foreground">— {h.note}</span>}
                </div>
                <span className="font-mono text-muted-foreground">
                  {new Date(h.createdAt).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Shipment Details */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Truck className="h-4 w-4 text-sky-600" />
              Shipping & Courier Tracking
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {order.shipment ? (
              <>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Courier</span>
                  <span className="font-semibold">
                    {order.shipment.courierName || order.shipment.partner}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Tracking / AWB</span>
                  <span className="font-mono font-semibold">{order.shipment.trackingNumber}</span>
                </div>
                {order.shipment.isSimulated && (
                  <Badge variant="warning">Simulated Sandbox Tracking</Badge>
                )}
                <div className="space-y-2 border-t border-border/70 pt-3">
                  {(order.shipment.trackingHistory || []).map((ev, i) => (
                    <div key={i} className="text-xs">
                      <p className="font-semibold">
                        {ev.status} • {ev.location}
                      </p>
                      <p className="text-muted-foreground">{ev.description}</p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">
                Shipment label will be assigned once your order is packed.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Delivery Address */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="h-4 w-4 text-sky-600" />
              Delivery Address
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p className="font-semibold">{order.shippingAddressSnap?.fullName}</p>
            <p className="text-muted-foreground">
              {order.shippingAddressSnap?.addressLine1}, {order.shippingAddressSnap?.city},{' '}
              {order.shippingAddressSnap?.state} - {order.shippingAddressSnap?.postalCode}
            </p>
            <p className="font-mono text-xs text-muted-foreground">
              {order.shippingAddressSnap?.mobile}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Items & Payment Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Package className="h-4 w-4 text-sky-600" />
            Order Items & Totals
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {order.items.map((item) => (
            <div key={item.id} className="flex justify-between border-b border-border/60 pb-2">
              <div>
                <p className="font-medium">{item.productNameSnap}</p>
                <p className="text-xs text-muted-foreground">
                  SKU {item.skuSnap} {item.variantSnap ? `• ${item.variantSnap}` : ''} • Qty{' '}
                  {item.quantity}
                </p>
              </div>
              <span className="font-mono font-semibold">{formatCurrency(item.lineTotal)}</span>
            </div>
          ))}
          <div className="flex justify-between pt-2 text-base font-bold">
            <span>Total Paid ({order.paymentMethod})</span>
            <span className="font-mono">{formatCurrency(order.totalAmount)}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
