import Link from 'next/link';
import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/api';
import type { AdminProductDto } from '@groceryos/types';
import { formatMoney } from '@groceryos/ui';

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: { archived?: string };
}) {
  const includeArchived = searchParams.archived === '1';
  const products = await adminApi<AdminProductDto[]>(
    `/catalog/admin/products${includeArchived ? '?includeArchived=1' : ''}`,
  ).catch(() => [] as AdminProductDto[]);

  return (
    <AdminShell>
      <header className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl">Catalog</h1>
          <p className="text-sm text-surface-fg/60">{products.length} products</p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <a
            href="/catalog"
            className={!includeArchived ? 'text-primary font-medium' : 'text-surface-fg/60 hover:underline'}
          >
            Active
          </a>
          <a
            href="/catalog?archived=1"
            className={includeArchived ? 'text-primary font-medium' : 'text-surface-fg/60 hover:underline'}
          >
            Include archived
          </a>
          <Link
            href="/catalog/new"
            className="px-3 py-1.5 rounded-brand bg-primary text-primary-fg text-sm"
          >
            + New product
          </Link>
        </div>
      </header>

      <div className="rounded-brand border border-border bg-surface overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-surface-muted text-left text-xs uppercase tracking-wider text-surface-fg/60">
            <tr>
              <th className="p-3">Product</th>
              <th className="p-3">Brand</th>
              <th className="p-3 text-right">Price</th>
              <th className="p-3 text-right">Stock</th>
              <th className="p-3">Status</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {products.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-surface-fg/50 text-center">
                  No products. <Link className="text-primary underline" href="/catalog/new">Add the first one.</Link>
                </td>
              </tr>
            )}
            {products.map((p) => (
              <tr key={p.id} className="border-t border-border hover:bg-surface-muted/50">
                <td className="p-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-brand bg-surface-muted overflow-hidden flex-shrink-0">
                      {p.imageUrls[0] && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.imageUrls[0]} alt="" className="w-full h-full object-cover" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <Link className="font-medium hover:underline truncate block" href={`/catalog/${p.id}`}>
                        {p.name}
                      </Link>
                      <div className="text-xs text-surface-fg/60 font-mono">{p.sku}</div>
                    </div>
                  </div>
                </td>
                <td className="p-3 text-surface-fg/70">{p.brand ?? '—'}</td>
                <td className="p-3 text-right tabular-nums">
                  {p.defaultVariant
                    ? formatMoney({ cents: p.defaultVariant.priceCents, currency: 'USD' })
                    : '—'}
                </td>
                <td className="p-3 text-right tabular-nums">
                  {p.inventory ? p.inventory.quantityOnHand : '—'}
                </td>
                <td className="p-3">
                  <StatusBadge status={p.status} />
                </td>
                <td className="p-3 text-right">
                  <Link href={`/catalog/${p.id}`} className="text-primary text-xs hover:underline">
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

function StatusBadge({ status }: { status: 'draft' | 'active' | 'archived' }) {
  const cls = {
    draft: 'bg-amber-100 text-amber-700',
    active: 'bg-emerald-100 text-emerald-700',
    archived: 'bg-surface-muted text-surface-fg/60',
  }[status];
  return <span className={`text-xs px-2 py-0.5 rounded-full ${cls}`}>{status}</span>;
}
