import { sf } from '@/lib/api';
import { ProductCard } from '@groceryos/ui';
import { notFound } from 'next/navigation';

export default async function CategoryPage({ params }: { params: { slug: string } }) {
  const [categories, products] = await Promise.all([
    sf.categories(),
    sf.products({ category: params.slug, limit: 60 }),
  ]);
  const cat = categories.find((c) => c.slug === params.slug);
  if (!cat) notFound();

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <header className="mb-6">
        <h1 className="font-display text-3xl">{cat.name}</h1>
        <p className="text-sm text-surface-fg/60 mt-1">{products.length} items</p>
      </header>
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} href={`/p/${p.slug}`} />
        ))}
      </div>
      {products.length === 0 && (
        <p className="text-surface-fg/60 mt-6">No products yet in this category.</p>
      )}
    </div>
  );
}
