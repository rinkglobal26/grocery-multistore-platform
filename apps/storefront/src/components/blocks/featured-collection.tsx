import { sf } from '@/lib/api';
import { ProductCard } from '@groceryos/ui';

interface Content { title: string; productSlugs: string[]; }

export async function FeaturedCollection({ content }: { content: Content }) {
  const products = await Promise.all(
    content.productSlugs.map((slug) => sf.product(slug).catch(() => null)),
  );
  const list = products.filter(Boolean) as Array<NonNullable<typeof products[number]>>;
  if (list.length === 0) return null;

  return (
    <section className="max-w-6xl mx-auto px-4">
      <h2 className="font-display text-2xl mb-4">{content.title}</h2>
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
        {list.map((p) => (
          <ProductCard key={p.id} product={p} href={`/p/${p.slug}`} />
        ))}
      </div>
    </section>
  );
}
