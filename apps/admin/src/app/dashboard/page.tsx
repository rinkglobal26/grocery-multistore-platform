import Link from 'next/link';
import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/api';
import { formatMoney } from '@groceryos/ui';
import type { DashboardMetricsDto } from '@groceryos/types';

const EMPTY: DashboardMetricsDto = {
  todayRevenue: { cents: 0, currency: 'USD' },
  todayOrders: 0,
  openOrders: 0,
  lowStockCount: 0,
  recentOrders: [],
  topProducts: [],
  lowStockItems: [],
};

export default async function Dashboard() {
  const m = await adminApi<DashboardMetricsDto>('/dashboard').catch(() => EMPTY);

  return (
    <AdminShell>
      <header className="mb-6">
        <h1 className="font-display text-2xl">Dashboard</h1>
        <p className="text-sm text-surface-fg/60">Today at a glance.</p>
      </header>

      <div className="grid md:grid-cols-4 gap-4">
        <Stat label="Revenue today" value={formatMoney(m.todayRevenue)} />
        <Stat label="Orders today" value={m.todayOrders.toString()} />
        <Stat label="Open orders" value={m.openOrders.toString()} accent={m.openOrders > 0} />
        <Stat
          label="Low-stock items"
          value={m.lowStockCount.toString()}
          accent={m.lowStockCount > 0}
        />
      </div>

      <div className="mt-8 grid lg:grid-cols-2 gap-6">
        <section>
          <h2 className="font-medium mb-2">Recent orders</h2>
          <div className="rounded-brand border border-border bg-surface overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-surface-muted text-left text-xs uppercase tracking-wider text-surface-fg/60">
                <tr>
                  <th className="p-3">Order</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {m.recentOrders.length === 0 && (
                  <tr>
                    <td colSpan={3} className="p-6 text-surface-fg/50 text-center">
                      No orders yet.
                    </td>
                  </tr>
                )}
                {m.recentOrders.map((o) => (
                  <tr key={o.id} className="border-t border-border">
                    <td className="p-3">
                      <Link className="font-medium hover:underline" href={`/orders/${o.id}`}>
                        {o.number}
                      </Link>
                      <div className="text-xs text-surface-fg/60">{o.customerName}</div>
                    </td>
                    <td className="p-3">
                      <StatusPill status={o.status} />
                    </td>
                    <td className="p-3 text-right tabular-nums">{formatMoney(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 className="font-medium mb-2">Top products (last 7 days)</h2>
          <div className="rounded-brand border border-border bg-surface overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-surface-muted text-left text-xs uppercase tracking-wider text-surface-fg/60">
                <tr>
                  <th className="p-3">Product</th>
                  <th className="p-3 text-right">Sold</th>
                  <th className="p-3 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {m.topProducts.length === 0 && (
                  <tr>
                    <td colSpan={3} className="p-6 text-surface-fg/50 text-center">
                      No sales yet this week.
                    </td>
                  </tr>
                )}
                {m.topProducts.map((p) => (
                  <tr key={p.productSlug} className="border-t border-border">
                    <td className="p-3">{p.productName}</td>
                    <td className="p-3 text-right tabular-nums">{p.quantitySold}</td>
                    <td className="p-3 text-right tabular-nums">{formatMoney(p.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="mt-8">
        <h2 className="font-medium mb-2">Low-stock alerts</h2>
        <div className="rounded-brand border border-border bg-surface overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-surface-muted text-left text-xs uppercase tracking-wider text-surface-fg/60">
              <tr>
                <th className="p-3">Product</th>
                <th className="p-3 text-right">On hand</th>
                <th className="p-3 text-right">Threshold</th>
                <th className="p-3"></th>
              </tr>
            </thead>
            <tbody>
              {m.lowStockItems.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-6 text-surface-fg/50 text-center">
                    All stock is above its threshold. Nice.
                  </td>
                </tr>
              )}
              {m.lowStockItems.map((l) => (
                <tr key={l.variantId} className="border-t border-border">
                  <td className="p-3">{l.productName}</td>
                  <td className="p-3 text-right tabular-nums">
                    <span className={l.quantityOnHand === 0 ? 'text-red-600 font-medium' : ''}>
                      {l.quantityOnHand}
                    </span>
                  </td>
                  <td className="p-3 text-right tabular-nums text-surface-fg/60">
                    {l.lowStockThreshold}
                  </td>
                  <td className="p-3 text-right">
                    <Link href="/inventory" className="text-primary text-xs hover:underline">
                      Adjust
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AdminShell>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div
      className={
        'rounded-brand border p-4 bg-surface ' +
        (accent ? 'border-amber-300' : 'border-border')
      }
    >
      <div className="text-xs uppercase tracking-wider text-surface-fg/60">{label}</div>
      <div className="text-2xl font-semibold mt-1">{value}</div>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const colour: Record<string, string> = {
    pending_payment: 'bg-amber-100 text-amber-700',
    confirmed: 'bg-blue-100 text-blue-700',
    picking: 'bg-purple-100 text-purple-700',
    packed: 'bg-purple-100 text-purple-700',
    ready: 'bg-emerald-100 text-emerald-700',
    out_for_delivery: 'bg-emerald-100 text-emerald-700',
    delivered: 'bg-surface-muted text-surface-fg/70',
    cancelled: 'bg-red-100 text-red-700',
    refunded: 'bg-red-100 text-red-700',
  };
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full ${colour[status] ?? 'bg-surface-muted'}`}>
      {status}
    </span>
  );
}
