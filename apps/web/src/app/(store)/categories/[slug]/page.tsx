import { CatalogExplorer } from '@/components/products/catalog-explorer';

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const label = slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <CatalogExplorer
      title={label}
      subtitle={`Browsing products in ${label}`}
      fixedCategorySlug={slug}
    />
  );
}
