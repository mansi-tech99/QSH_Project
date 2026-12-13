import { CatalogExplorer } from '@/components/products/catalog-explorer';

export default async function SearchResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  return (
    <CatalogExplorer
      title={q ? `Search results for "${q}"` : 'Search Catalog'}
      subtitle="Search by product name, brand, category, product ID, SKU, or keywords."
      initialQuery={q || ''}
    />
  );
}
