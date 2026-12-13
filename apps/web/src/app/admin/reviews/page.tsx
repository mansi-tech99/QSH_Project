'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { apiRequest } from '@/lib/api-client';

export default function AdminReviewsPage() {
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['admin-reviews'],
    queryFn: () =>
      apiRequest<{
        items: Array<{
          id: string;
          rating: number;
          title?: string | null;
          comment: string;
          isVerifiedPurchase: boolean;
          moderationStatus: string;
          user: { fullName: string };
          product: { name: string };
        }>;
      }>('/admin/reviews'),
  });

  const moderate = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    await apiRequest(`/admin/reviews/${id}/moderate`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    toast.success(`Review ${status.toLowerCase()}`);
    queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
  };

  return (
    <AdminShell title="Review Moderation">
      <div className="space-y-4">
        {(data?.items ?? []).length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              No customer reviews submitted yet.
            </CardContent>
          </Card>
        ) : (
          data!.items.map((r) => (
            <Card key={r.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{r.product.name}</span>
                    <Badge variant="outline">{r.moderationStatus}</Badge>
                    {r.isVerifiedPurchase && <Badge variant="success">Verified</Badge>}
                  </div>
                  <div className="flex items-center gap-1 text-amber-500">
                    {Array.from({ length: r.rating }).map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-current" />
                    ))}
                    <span className="ml-2 text-xs text-muted-foreground">by {r.user.fullName}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">{r.comment}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => moderate(r.id, 'APPROVED')}>
                    Approve
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => moderate(r.id, 'REJECTED')}>
                    Reject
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
