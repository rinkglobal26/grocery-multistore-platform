import Link from 'next/link';
import { sf } from '@/lib/api';

interface Content { categorySlugs: string[]; }

export async function CategoryTiles({ content }: { content: Content }) {
  const all = await sf.categories();
  const tiles = content.categorySlugs
    .map((slug) => all.find((c) => c.slug === slug))
    .filter(Boolean) as typeof all;

  return (
    <section className="max-w-6xl mx-auto px-4">
      <h2 className="font-display text-2xl mb-4">Shop by category</h2>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {tiles.map((c) => (
          <Link
            key={c.id}
            href={`/c/${c.slug}`}
            className="aspect-square rounded-brand bg-surface-muted hover:bg-border transition-colors flex items-center justify-center text-center p-3 font-medium"
          >
            {c.name}
          </Link>
        ))}
      </div>
    </section>
  );
}
