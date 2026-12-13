'use client';

import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Star } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { apiRequest } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export default function MyReviewsPage() {
  const user = useAuthStore((s) => s.user);
  const { data: reviews, isLoading } = useQuery({
    queryKey: ['my-reviews'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: string;
          rating: number;
          title?: string | null;
          comment: string;
          isVerifiedPurchase: boolean;
          moderationStatus: string;
          createdAt: string;
          product: { id: string; name: string; slug: string };
        }>
      >('/reviews/me'),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold">Sign in to view your reviews</h1>
        <Link href="/login">
          <Button variant="accent" className="mt-4">
            Sign In
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="mb-6 font-display text-3xl font-bold">My Product Reviews</h1>
      {isLoading ? (
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
      ) : !reviews || reviews.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          You haven&apos;t reviewed any delivered purchases yet.
        </p>
      ) : (
        <div className="space-y-4">
          {reviews.map((r) => (
            <Card key={r.id}>
              <CardContent className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link
                    href={`/products/${r.product.slug}`}
                    className="font-display text-base font-semibold hover:text-sky-600"
                  >
                    {r.product.name}
                  </Link>
                  <div className="flex items-center gap-2">
                    {r.isVerifiedPurchase && (
                      <Badge variant="success" className="gap-1">
                        <CheckCircle2 className="h-3 w-3" /> Verified Purchase
                      </Badge>
                    )}
                    <Badge variant="outline">{r.moderationStatus}</Badge>
                  </div>
                </div>
                <div className="mt-2 flex items-center gap-1 text-amber-500">
                  {Array.from({ length: r.rating }).map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-current" />
                  ))}
                </div>
                {r.title && <p className="mt-2 font-semibold">{r.title}</p>}
                <p className="mt-1 text-sm text-muted-foreground">{r.comment}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
