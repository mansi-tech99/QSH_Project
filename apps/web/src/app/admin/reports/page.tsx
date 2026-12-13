'use client';

import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { AdminShell } from '@/components/admin/admin-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest } from '@/lib/api-client';

const REPORT_TYPES = [
  { id: 'daily_sales', label: 'Daily Sales' },
  { id: 'weekly_sales', label: 'Weekly Sales' },
  { id: 'monthly_sales', label: 'Monthly Sales' },
  { id: 'annual_sales', label: 'Annual Sales' },
  { id: 'product_sales', label: 'Product-wise Sales' },
  { id: 'category_sales', label: 'Category-wise Sales' },
  { id: 'customer_orders', label: 'Customer-wise Orders' },
  { id: 'payments', label: 'Payment Reports' },
  { id: 'profit_estimation', label: 'Profit Estimation' },
  { id: 'inventory', label: 'Inventory Reports' },
];

export default function AdminReportsPage() {
  const [type, setType] = useState('daily_sales');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const { data: report, isLoading } = useQuery({
    queryKey: ['admin-report', type, from, to],
    queryFn: () => {
      const qs = new URLSearchParams({ type });
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      return apiRequest<{
        title: string;
        calculationBasis?: string;
        columns: string[];
        rows: Array<Array<string | number>>;
      }>(`/admin/reports?${qs.toString()}`);
    },
  });

  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

  const downloadExport = (format: 'csv' | 'xlsx' | 'pdf') => {
    const qs = new URLSearchParams({ type, format });
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    window.open(`${apiBase}/admin/reports/export?${qs.toString()}`, '_blank');
  };

  return (
    <AdminShell title="Reports & Analytics">
      <div className="space-y-6">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Report Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="mt-1 block h-10 rounded-lg border border-input bg-card px-3 text-sm"
            >
              {REPORT_TYPES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">From Date</label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">To Date</label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="outline" onClick={() => downloadExport('csv')}>
              <Download className="h-4 w-4" /> CSV
            </Button>
            <Button size="sm" variant="outline" onClick={() => downloadExport('xlsx')}>
              <Download className="h-4 w-4" /> Excel (.xlsx)
            </Button>
            <Button size="sm" variant="accent" onClick={() => downloadExport('pdf')}>
              <Download className="h-4 w-4" /> PDF
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{report?.title || 'Loading report...'}</CardTitle>
            {report?.calculationBasis && (
              <p className="text-xs text-sky-700 dark:text-sky-300">
                Calculation Basis: {report.calculationBasis}
              </p>
            )}
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  {(report?.columns ?? []).map((col) => (
                    <th key={col} className="px-4 py-3">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      Generating report...
                    </td>
                  </tr>
                ) : (report?.rows ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      No records found for this reporting period.
                    </td>
                  </tr>
                ) : (
                  report!.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-4 py-3 font-mono text-xs">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
