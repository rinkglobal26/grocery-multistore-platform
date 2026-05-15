import { sf } from '@/lib/api';
import { ProductCard } from '@groceryos/ui';

export default async function SearchPage({ searchParams }: { searchParams: { q?: string } }) {
  const q = searchParams.q ?? '';
  const products = q ? await sf.products({ q, limit: 60 }) : [];
  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <form>
        <input
          name="q"
          defaultValue={q}
          placeholder="Search for produce, brands, recipes…"
          className="w-full max-w-xl px-4 py-3 rounded-brand border border-border bg-surface"
        />
      </form>
      {q && (
        <p className="text-sm text-surface-fg/60">
          {products.length} results for &ldquo;{q}&rdquo;
        </p>
      )}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} href={`/p/${p.slug}`} />
        ))}
      </div>
    </div>
  );
}
