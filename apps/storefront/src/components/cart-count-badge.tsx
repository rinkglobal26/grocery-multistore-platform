'use client';

import { useCart } from './cart-provider';
import Link from 'next/link';

export function CartCountBadge() {
  const { cart, loading } = useCart();
  const count = cart?.itemCount ?? 0;
  return (
    <Link
      href="/cart"
      className="relative px-3 py-1.5 rounded-brand bg-primary text-primary-fg text-sm inline-flex items-center gap-2"
    >
      Cart
      {!loading && count > 0 && (
        <span className="inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1 text-xs rounded-full bg-accent text-accent-fg">
          {count}
        </span>
      )}
    </Link>
  );
}
