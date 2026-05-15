'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { OrderStatusDto } from '@groceryos/types';

interface Props {
  orderId: string;
  status: OrderStatusDto;
  fulfillmentType: 'pickup' | 'delivery' | 'curbside';
  advanceAction: (orderId: string, to: OrderStatusDto) => Promise<void>;
}

const PICKUP_LADDER: OrderStatusDto[] = [
  'confirmed',
  'picking',
  'packed',
  'ready',
  'delivered',
];
const DELIVERY_LADDER: OrderStatusDto[] = [
  'confirmed',
  'picking',
  'packed',
  'ready',
  'out_for_delivery',
  'delivered',
];

export function StatusForm({ orderId, status, fulfillmentType, advanceAction }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const ladder = fulfillmentType === 'delivery' ? DELIVERY_LADDER : PICKUP_LADDER;
  const idx = ladder.indexOf(status);
  const next = idx >= 0 && idx < ladder.length - 1 ? ladder[idx + 1] : null;
  const terminal = ['delivered', 'cancelled', 'refunded'].includes(status);

  function go(to: OrderStatusDto) {
    setError(null);
    startTransition(async () => {
      try {
        await advanceAction(orderId, to);
        router.refresh();
      } catch (e: any) {
        setError(e.message ?? String(e));
      }
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {ladder.map((s, i) => (
          <span
            key={s}
            className={
              'text-xs px-2 py-1 rounded-full ' +
              (i < idx
                ? 'bg-surface-muted text-surface-fg/60'
                : i === idx
                  ? 'bg-primary text-primary-fg'
                  : 'bg-surface-muted text-surface-fg/40')
            }
          >
            {s}
          </span>
        ))}
      </div>

      {!terminal && (
        <div className="flex flex-wrap gap-2">
          {next && (
            <button
              onClick={() => go(next)}
              disabled={pending}
              className="px-3 py-2 rounded-brand bg-primary text-primary-fg text-sm disabled:opacity-60"
            >
              Mark {next.replace(/_/g, ' ')}
            </button>
          )}
          {status !== 'cancelled' && (
            <button
              onClick={() => {
                if (confirm('Cancel this order? Stock will be restored.')) go('cancelled');
              }}
              disabled={pending}
              className="px-3 py-2 rounded-brand border border-red-300 text-red-700 text-sm disabled:opacity-60"
            >
              Cancel order
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-brand p-2">
          {error}
        </div>
      )}
    </div>
  );
}
