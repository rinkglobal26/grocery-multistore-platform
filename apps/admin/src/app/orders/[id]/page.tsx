import Link from 'next/link';
import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/api';
import { formatMoney } from '@groceryos/ui';
import { StatusForm } from './status-form';
import type { OrderDto, OrderStatusDto } from '@groceryos/types';
import { revalidatePath } from 'next/cache';

async function advanceAction(orderId: string, to: OrderStatusDto) {
  'use server';
  await adminApi<OrderDto>(`/orders/${orderId}/advance`, {
    init: { method: 'POST', body: JSON.stringify({ to }) },
  });
  revalidatePath(`/orders/${orderId}`);
}

export default async function OrderDetail({ params }: { params: { id: string } }) {
  const order = await adminApi<OrderDto>(`/orders/${params.id}`).catch(() => null);

  if (!order) {
    return (
      <AdminShell>
        <div className="text-surface-fg/60">Order not found.</div>
      </AdminShell>
    );
  }

  return (
    <AdminShell>
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <Link href="/orders" className="text-sm text-surface-fg/60 hover:underline">
            ← All orders
          </Link>
          <h1 className="font-display text-2xl mt-1">Order {order.number}</h1>
          <div className="text-sm text-surface-fg/60">
            {new Date(order.createdAt).toLocaleString()} · {order.fulfillmentType}
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs uppercase tracking-wider text-surface-fg/60">Total</div>
          <div className="text-2xl font-semibold tabular-nums">{formatMoney(order.total)}</div>
        </div>
      </header>

      <div className="grid lg:grid-cols-[1fr_320px] gap-6">
        <div className="space-y-6">
          <section className="rounded-brand border border-border bg-surface p-4">
            <h2 className="font-medium mb-3">Status</h2>
            <StatusForm
              orderId={order.id}
              status={order.status}
              fulfillmentType={order.fulfillmentType}
              advanceAction={advanceAction}
            />
          </section>

          <section className="rounded-brand border border-border bg-surface overflow-hidden">
            <h2 className="font-medium p-3 border-b border-border">Items</h2>
            <table className="w-full text-sm">
              <tbody>
                {order.items.map((l) => (
                  <tr key={l.id} className="border-b border-border last:border-b-0">
                    <td className="p-3">{l.productName}</td>
                    <td className="p-3 text-right tabular-nums w-16">×{l.quantity}</td>
                    <td className="p-3 text-right tabular-nums w-24 text-surface-fg/70">
                      {formatMoney(l.unitPrice)}
                    </td>
                    <td className="p-3 text-right tabular-nums w-24 font-medium">
                      {formatMoney(l.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {order.customerNote && (
            <section className="rounded-brand border border-border bg-surface p-4">
              <h2 className="font-medium mb-1">Customer note</h2>
              <p className="text-sm text-surface-fg/80">{order.customerNote}</p>
            </section>
          )}
        </div>

        <aside className="space-y-4">
          <section className="rounded-brand border border-border bg-surface p-4">
            <h2 className="font-medium mb-2">Customer</h2>
            <div className="text-sm">
              {[order.customer.firstName, order.customer.lastName].filter(Boolean).join(' ')}
            </div>
            <div className="text-xs text-surface-fg/60">{order.customer.email}</div>
            {order.customer.phone && (
              <div className="text-xs text-surface-fg/60">{order.customer.phone}</div>
            )}
          </section>

          {order.slot && (
            <section className="rounded-brand border border-border bg-surface p-4">
              <h2 className="font-medium mb-1">Pickup window</h2>
              <div className="text-sm">
                {new Date(order.slot.startsAt).toLocaleString(undefined, {
                  weekday: 'long',
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </div>
              <div className="text-xs text-surface-fg/60">
                until{' '}
                {new Date(order.slot.endsAt).toLocaleTimeString(undefined, {
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </div>
            </section>
          )}

          <section className="rounded-brand border border-border bg-surface p-4 text-sm space-y-1">
            <h2 className="font-medium mb-2">Totals</h2>
            <Row label="Subtotal" value={formatMoney(order.subtotal)} />
            {order.tax.cents > 0 && <Row label="Tax" value={formatMoney(order.tax)} />}
            {order.deliveryFee.cents > 0 && (
              <Row label="Delivery fee" value={formatMoney(order.deliveryFee)} />
            )}
            <div className="border-t border-border pt-2 mt-2">
              <Row label="Total" value={formatMoney(order.total)} bold />
            </div>
          </section>
        </aside>
      </div>
    </AdminShell>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={'flex justify-between ' + (bold ? 'font-medium' : '')}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
