'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest } from '@/lib/api-client';

export default function AdminSupportPage() {
  const queryClient = useQueryClient();
  const [replyText, setReplyText] = useState<Record<string, string>>({});

  const { data } = useQuery({
    queryKey: ['admin-support-tickets'],
    queryFn: () =>
      apiRequest<{
        items: Array<{
          id: string;
          ticketNumber: string;
          subject: string;
          category: string;
          status: string;
          guestName?: string | null;
          guestEmail?: string | null;
          user?: { fullName: string; email: string } | null;
          messages: Array<{ id: string; senderType: string; message: string }>;
        }>;
      }>('/admin/support/tickets'),
  });

  const sendReply = async (id: string, status: string) => {
    const message = replyText[id]?.trim();
    if (!message) return;
    await apiRequest(`/admin/support/tickets/${id}/reply`, {
      method: 'PATCH',
      body: JSON.stringify({ message, status }),
    });
    setReplyText((prev) => ({ ...prev, [id]: '' }));
    toast.success('Reply sent');
    queryClient.invalidateQueries({ queryKey: ['admin-support-tickets'] });
  };

  return (
    <AdminShell title="Customer Support Tickets">
      <div className="space-y-4">
        {(data?.items ?? []).length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              No support tickets in the queue.
            </CardContent>
          </Card>
        ) : (
          data!.items.map((t) => (
            <Card key={t.id}>
              <CardContent className="space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs text-muted-foreground">
                      {t.ticketNumber} • {t.category}
                    </span>
                    <h3 className="font-semibold">{t.subject}</h3>
                    <p className="text-xs text-muted-foreground">
                      {t.user?.fullName || t.guestName} ({t.user?.email || t.guestEmail})
                    </p>
                  </div>
                  <Badge>{t.status}</Badge>
                </div>

                <div className="space-y-2 rounded-lg bg-secondary/40 p-3 text-sm">
                  {t.messages.map((m) => (
                    <div key={m.id}>
                      <span className="text-xs font-bold text-sky-600">{m.senderType}: </span>
                      <span>{m.message}</span>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2">
                  <Input
                    placeholder="Write support response..."
                    value={replyText[t.id] || ''}
                    onChange={(e) => setReplyText((prev) => ({ ...prev, [t.id]: e.target.value }))}
                  />
                  <Button size="sm" variant="outline" onClick={() => sendReply(t.id, 'WAITING_CUSTOMER')}>
                    Reply
                  </Button>
                  <Button size="sm" variant="accent" onClick={() => sendReply(t.id, 'RESOLVED')}>
                    Reply & Resolve
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </AdminShell>
  );
}
