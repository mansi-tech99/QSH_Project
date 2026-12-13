'use client';

import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  IndianRupee,
  Package,
  ShoppingCart,
  TrendingUp,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AdminShell } from '@/components/admin/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';

interface DashboardResponse {
  kpis: {
    totalSales: number;
    totalRevenue: number;
    totalOrders: number;
    pendingOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    totalCustomers: number;
    totalProducts: number;
    lowStockProductsCount: number;
    todaySales: number;
    monthlySales: number;
  };
  salesChart: Array<{ date: string; revenue: number; orders: number }>;
  orderStatusChart: Array<{ status: string; count: number }>;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    totalAmount: number | string;
    placedAt: string;
    user: { fullName: string; email: string };
  }>;
  recentCustomers: Array<{ id: string; fullName: string; email: string; createdAt: string }>;
  topSellingProducts: Array<{
    id: string;
    name: string;
    sku: string;
    sellingPrice: number | string;
    salesCount: number;
  }>;
  lowStockAlerts: Array<{
    id: string;
    sku: string;
    availableQuantity: number;
    lowStockThreshold: number;
    product: { name: string };
    variant?: { name: string } | null;
  }>;
  recentActivities: Array<{ id: string; action: string; actorEmail?: string | null; createdAt: string }>;
}

export default function AdminDashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => apiRequest<DashboardResponse>('/admin/dashboard'),
  });

  const kpis = data?.kpis;

  return (
    <AdminShell title="Dashboard Overview">
      {isLoading || !kpis ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Total Revenue</p>
                  <p className="mt-1 font-mono text-2xl font-bold">
                    {formatCurrency(kpis.totalRevenue)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {kpis.totalSales} confirmed sales
                  </p>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600">
                  <IndianRupee className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Today&apos;s / Monthly Sales</p>
                  <p className="mt-1 font-mono text-xl font-bold">
                    {formatCurrency(kpis.todaySales)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Month: {formatCurrency(kpis.monthlySales)}
                  </p>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
                  <TrendingUp className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Orders Breakdown</p>
                  <p className="mt-1 font-mono text-2xl font-bold">{kpis.totalOrders}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {kpis.pendingOrders} pending • {kpis.completedOrders} delivered •{' '}
                    {kpis.cancelledOrders} cancelled
                  </p>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600">
                  <ShoppingCart className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Catalog & Customers</p>
                  <p className="mt-1 font-mono text-2xl font-bold">{kpis.totalCustomers} Customers</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {kpis.totalProducts} products •{' '}
                    <span className="text-rose-600 font-semibold">
                      {kpis.lowStockProductsCount} low stock
                    </span>
                  </p>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600">
                  <Users className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Revenue Trend (Last 30 Days)</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {data.salesChart.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    No order revenue recorded in the last 30 days yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.salesChart}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="date" fontSize={11} />
                      <YAxis fontSize={11} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#0284C7"
                        fill="#0284C7"
                        fillOpacity={0.18}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Orders by Status</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {data.orderStatusChart.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    No order status data yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.orderStatusChart}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="status" fontSize={10} />
                      <YAxis fontSize={11} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#0D9488" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Operational Lists */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Recent Orders</CardTitle>
                <Link href="/admin/orders" className="text-xs text-sky-600 hover:underline">
                  Manage all →
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.recentOrders.map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between rounded-lg border border-border/60 p-3 text-sm"
                  >
                    <div>
                      <p className="font-mono font-semibold">{o.orderNumber}</p>
                      <p className="text-xs text-muted-foreground">{o.user.fullName}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-bold">{formatCurrency(o.totalAmount)}</p>
                      <Badge variant="outline">{o.status}</Badge>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                  Low Stock Alerts
                </CardTitle>
                <Link href="/admin/inventory" className="text-xs text-sky-600 hover:underline">
                  Restock →
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.lowStockAlerts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">All tracked SKUs are healthy.</p>
                ) : (
                  data.lowStockAlerts.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm"
                    >
                      <div>
                        <p className="font-medium">{inv.product.name}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {inv.sku} {inv.variant ? `• ${inv.variant.name}` : ''}
                        </p>
                      </div>
                      <Badge variant={inv.availableQuantity <= 0 ? 'danger' : 'warning'}>
                        {inv.availableQuantity} left
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Package className="h-4 w-4 text-sky-600" />
                  Top-Selling Products
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.topSellingProducts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-sm">
                    <span className="truncate font-medium">{p.name}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {p.salesCount} sold • {formatCurrency(p.sellingPrice)}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent Admin Activities & Customers</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {data.recentActivities.map((a) => (
                  <div key={a.id} className="flex items-center justify-between border-b border-border/50 pb-1.5">
                    <span>
                      <strong>{a.action}</strong> ({a.actorEmail || 'system'})
                    </span>
                    <span className="font-mono text-muted-foreground">
                      {new Date(a.createdAt).toLocaleTimeString('en-IN')}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
