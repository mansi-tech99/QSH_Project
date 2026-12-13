import { AdminShell } from '@/components/admin/admin-shell';
import { ProductForm } from '@/components/admin/product-form';

export default function AddProductPage() {
  return (
    <AdminShell title="Add Product">
      <ProductForm />
    </AdminShell>
  );
}
