'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { AdminShell } from '@/components/admin/admin-shell';
import { ProductForm, ProductInitialData } from '@/components/admin/product-form';
import { apiRequest } from '@/lib/api-client';

export default function EditProductPage() {
  const { id } = useParams<{ id: string }>();

  const { data: product, isLoading } = useQuery({
    queryKey: ['admin-product-edit', id],
    queryFn: () => apiRequest<ProductInitialData>(`/admin/products/${id}`),
  });

  return (
    <AdminShell title="Edit Product">
      {isLoading ? (
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      ) : product ? (
        <ProductForm initial={product} />
      ) : (
        <p className="text-sm text-muted-foreground">Product not found.</p>
      )}
    </AdminShell>
  );
}
