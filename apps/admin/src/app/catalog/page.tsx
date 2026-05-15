import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/api';
import type { ProductCardDto } from '@groceryos/types';
import { formatMoney } from '@groceryos/ui';

export default async function CatalogPage() {
  const products = await adminApi<ProductCardDto[]>('/catalog/products?limit=100').catch(() => []);

  return (
    <AdminShell>
      <header className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="font-display text-2xl">Catalog</h1>
          <p className="text-sm text-surface-fg/60">{products.length} products</p>
        </div>
        <button className="px-3 py-1.5 rounded-brand bg-primary text-primary-fg text-sm">
          + Add product
        </button>
      </header>
      <div className="rounded-brand border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-surface-muted text-left">
            <tr>
              <th className="p-3">Product</th>
              <th className="p-3">Brand</th>
              <th className="p-3">Price</th>
              <th className="p-3">Stock</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-t border-border">
                <td className="p-3 font-medium">{p.name}</td>
                <td className="p-3 text-surface-fg/70">{p.brand ?? '—'}</td>
                <td className="p-3">{formatMoney(p.price)}</td>
                <td className="p-3">
                  {p.inStock ? (
                    <span className="text-emerald-600">In stock</span>
                  ) : (
                    <span className="text-red-600">Out</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
