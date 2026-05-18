import Link from 'next/link';
import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/api';
import { formatMoney } from '@groceryos/ui';
import type { OrderDto } from '@groceryos/types';

export default async function OrdersPage() {
  const orders = await adminApi<OrderDto[]>('/orders').catch(() => [] as OrderDto[]);

  return (
    <AdminShell>
      <header className="mb-6">
        <h1 className="font-display text-2xl">Orders</h1>
        <p className="text-sm text-surface-fg/60">{orders.length} total</p>
      </header>
      <div className="rounded-brand border border-border bg-surface overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-surface-muted text-left text-xs uppercase tracking-wider text-surface-fg/60">
            <tr>
              <th className="p-3">Order</th>
              <th className="p-3">Status</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Fulfillment</th>
              <th className="p-3 text-right">Total</th>
              <th className="p-3">Created</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-surface-fg/50 text-center">
                  No orders yet.
                </td>
              </tr>
            )}
            {orders.map((o) => (
              <tr key={o.id} className="border-t border-border hover:bg-surface-muted/50">
                <td className="p-3">
                  <Link className="font-medium hover:underline" href={`/orders/${o.id}`}>
                    {o.number}
                  </Link>
                </td>
                <td className="p-3">{o.status}</td>
                <td className="p-3">
                  {[o.customer.firstName, o.customer.lastName].filter(Boolean).join(' ')}
                  <div className="text-xs text-surface-fg/60">{o.customer.email}</div>
                </td>
                <td className="p-3">{o.fulfillmentType}</td>
                <td className="p-3 text-right tabular-nums">{formatMoney(o.total)}</td>
                <td className="p-3 text-surface-fg/70">
                  {new Date(o.createdAt).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
