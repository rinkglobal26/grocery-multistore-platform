'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useCart } from './cart-provider';

export function AddToCartButton({
  variantId,
  inStock,
  size = 'lg',
}: {
  variantId: string;
  inStock: boolean;
  size?: 'sm' | 'lg';
}) {
  const { addItem } = useCart();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);

  if (!inStock) {
    return (
      <button
        disabled
        className={
          'rounded-brand bg-surface-muted text-surface-fg/50 cursor-not-allowed ' +
          (size === 'lg' ? 'px-5 py-3' : 'px-3 py-1.5 text-sm')
        }
      >
        Out of stock
      </button>
    );
  }

  return (
    <button
      onClick={async () => {
        setBusy(true);
        try {
          await addItem(variantId, 1);
          setAdded(true);
          // Tell the cart-count badge to refresh on next route change
          router.refresh();
          setTimeout(() => setAdded(false), 1500);
        } finally {
          setBusy(false);
        }
      }}
      disabled={busy}
      className={
        'rounded-brand bg-primary text-primary-fg font-medium transition disabled:opacity-60 ' +
        (size === 'lg' ? 'px-5 py-3' : 'px-3 py-1.5 text-sm')
      }
    >
      {busy ? 'Adding…' : added ? 'Added ✓' : 'Add to cart'}
    </button>
  );
}
