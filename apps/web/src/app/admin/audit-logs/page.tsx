'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { AdminShell } from '@/components/admin/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest } from '@/lib/api-client';

export default function AdminAuditLogsPage() {
  const [actionFilter, setActionFilter] = useState('');

  const { data } = useQuery({
    queryKey: ['admin-audit-logs', actionFilter],
    queryFn: () =>
      apiRequest<{
        items: Array<{
          id: string;
          action: string;
          targetType: string;
          targetId?: string | null;
          actorEmail?: string | null;
          ipAddress?: string | null;
          metadata: Record<string, unknown>;
          createdAt: string;
        }>;
      }>(`/admin/audit-logs?limit=50${actionFilter ? `&action=${encodeURIComponent(actionFilter)}` : ''}`),
  });

  return (
    <AdminShell title="Security & Activity Audit Logs">
      <div className="space-y-4">
        <Input
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          placeholder="Filter by action (e.g. PRODUCT_CREATED, ORDER_STATUS_UPDATED)..."
          className="max-w-md"
        />

        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {(data?.items ?? []).map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {new Date(log.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 text-xs">{log.actorEmail || 'system'}</td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {log.action}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {log.targetType} {log.targetId ? `(${log.targetId.slice(0, 8)}...)` : ''}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground max-w-xs truncate">
                      {JSON.stringify(log.metadata)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
