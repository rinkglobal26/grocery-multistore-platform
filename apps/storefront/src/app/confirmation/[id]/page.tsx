'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ordersApi } from '@/lib/cart-client';
import { formatMoney } from '@groceryos/ui';
import type { OrderDto } from '@groceryos/types';

export default function ConfirmationPage({ params }: { params: { id: string } }) {
  const [order, setOrder] = useState<OrderDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ordersApi
      .get(params.id)
      .then(setOrder)
      .catch((e) => setError(String(e)));
  }, [params.id]);

  if (error) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-center space-y-3">
        <h1 className="font-display text-2xl">Order not found</h1>
        <Link href="/" className="text-primary underline">
          Back to home
        </Link>
      </div>
    );
  }
  if (!order) {
    return <div className="max-w-2xl mx-auto px-4 py-12">Loading order…</div>;
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-10 space-y-6">
      <header className="text-center space-y-2">
        <div className="text-4xl">🛒</div>
        <h1 className="font-display text-3xl">Thanks, {order.customer.firstName}!</h1>
        <p className="text-surface-fg/70">
          Your pickup order <span className="font-medium">{order.number}</span> is confirmed.
        </p>
      </header>

      {order.slot && (
        <div className="rounded-brand border border-border p-4 bg-surface">
          <div className="text-xs uppercase tracking-wider text-surface-fg/60">Pickup window</div>
          <div className="mt-1 font-medium">
            {new Date(order.slot.startsAt).toLocaleString(undefined, {
              weekday: 'long',
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            })}
            {' – '}
            {new Date(order.slot.endsAt).toLocaleTimeString(undefined, {
              hour: 'numeric',
              minute: '2-digit',
            })}
          </div>
        </div>
      )}

      <div className="rounded-brand border border-border bg-surface divide-y divide-border">
        {order.items.map((l) => (
          <div key={l.id} className="p-3 flex justify-between text-sm">
            <span>
              {l.quantity} × {l.productName}
            </span>
            <span className="tabular-nums">{formatMoney(l.lineTotal)}</span>
          </div>
        ))}
        <div className="p-3 flex justify-between text-sm">
          <span>Subtotal</span>
          <span className="tabular-nums">{formatMoney(order.subtotal)}</span>
        </div>
        {order.tax.cents > 0 && (
          <div className="p-3 flex justify-between text-sm">
            <span>Tax</span>
            <span className="tabular-nums">{formatMoney(order.tax)}</span>
          </div>
        )}
        <div className="p-3 flex justify-between font-medium">
          <span>Total (pay at pickup)</span>
          <span className="tabular-nums">{formatMoney(order.total)}</span>
        </div>
      </div>

      <p className="text-xs text-surface-fg/60 text-center">
        We&apos;ll text you when your order is ready.
      </p>

      <div className="text-center">
        <Link href="/" className="text-primary underline">
          Keep shopping
        </Link>
      </div>
    </div>
  );
}
