import { CatalogExplorer } from '@/components/products/catalog-explorer';
import { STORE_CATEGORIES } from '@/lib/store-categories';

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const label =
    STORE_CATEGORIES.find((category) => category.slug === slug)?.name ??
    slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <CatalogExplorer
      title={label}
      subtitle={`Browsing products in ${label}`}
      fixedCategorySlug={slug}
    />
  );
}
