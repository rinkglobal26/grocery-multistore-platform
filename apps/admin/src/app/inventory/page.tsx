import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/api';
import { AdjustForm } from './adjust-form';
import type { InventoryItemDto } from '@groceryos/types';
import { revalidatePath } from 'next/cache';

async function adjustAction(variantId: string, delta: number, reason: string) {
  'use server';
  await adminApi<InventoryItemDto>(`/inventory/${variantId}/adjust`, {
    init: { method: 'POST', body: JSON.stringify({ delta, reason }) },
  });
  revalidatePath('/inventory');
  revalidatePath('/dashboard');
}

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: { low?: string };
}) {
  const lowOnly = searchParams.low === '1';
  const items = await adminApi<InventoryItemDto[]>(
    `/inventory${lowOnly ? '?low=1' : ''}`,
  ).catch(() => [] as InventoryItemDto[]);

  return (
    <AdminShell>
      <header className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="font-display text-2xl">Inventory</h1>
          <p className="text-sm text-surface-fg/60">
            {items.length} {lowOnly ? 'low-stock' : 'variants'}
          </p>
        </div>
        <div className="text-sm flex gap-3">
          <a
            href="/inventory"
            className={!lowOnly ? 'text-primary font-medium' : 'text-surface-fg/60 hover:underline'}
          >
            All
          </a>
          <a
            href="/inventory?low=1"
            className={lowOnly ? 'text-primary font-medium' : 'text-surface-fg/60 hover:underline'}
          >
            Low stock only
          </a>
        </div>
      </header>

      <div className="rounded-brand border border-border bg-surface overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-surface-muted text-left text-xs uppercase tracking-wider text-surface-fg/60">
            <tr>
              <th className="p-3">Product</th>
              <th className="p-3">SKU</th>
              <th className="p-3 text-right">On hand</th>
              <th className="p-3 text-right">Reserved</th>
              <th className="p-3 text-right">Threshold</th>
              <th className="p-3">Status</th>
              <th className="p-3">Adjust</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-surface-fg/50 text-center">
                  {lowOnly ? 'Nothing low. Good shape.' : 'No inventory rows yet.'}
                </td>
              </tr>
            )}
            {items.map((it) => (
              <tr key={it.variantId} className="border-t border-border">
                <td className="p-3">
                  <div className="font-medium">{it.productName}</div>
                  {it.variantName !== 'Default' && (
                    <div className="text-xs text-surface-fg/60">{it.variantName}</div>
                  )}
                </td>
                <td className="p-3 font-mono text-xs">{it.sku}</td>
                <td className="p-3 text-right tabular-nums">
                  <span className={it.isOutOfStock ? 'text-red-600 font-medium' : ''}>
                    {it.quantityOnHand}
                  </span>
                </td>
                <td className="p-3 text-right tabular-nums text-surface-fg/60">
                  {it.quantityReserved}
                </td>
                <td className="p-3 text-right tabular-nums text-surface-fg/60">
                  {it.lowStockThreshold}
                </td>
                <td className="p-3">
                  {it.isOutOfStock ? (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                      Out
                    </span>
                  ) : it.isLowStock ? (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
                      Low
                    </span>
                  ) : (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                      OK
                    </span>
                  )}
                </td>
                <td className="p-3">
                  <AdjustForm
                    variantId={it.variantId}
                    currentQty={it.quantityOnHand}
                    adjustAction={adjustAction}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
