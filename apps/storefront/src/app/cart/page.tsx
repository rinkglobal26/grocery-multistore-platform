'use client';

import Link from 'next/link';
import { useCart } from '@/components/cart-provider';
import { formatMoney } from '@groceryos/ui';

export default function CartPage() {
  const { cart, loading, setQuantity, removeItem } = useCart();

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-surface-fg/60">Loading your cart…</div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center space-y-4">
        <h1 className="font-display text-3xl">Your cart is empty</h1>
        <p className="text-surface-fg/70">Find something good to start it off.</p>
        <Link
          href="/c/produce"
          className="inline-block px-4 py-2 rounded-brand bg-primary text-primary-fg"
        >
          Browse produce
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 grid md:grid-cols-[1fr_320px] gap-8">
      <div className="space-y-4">
        <h1 className="font-display text-3xl">Your cart</h1>
        <div className="rounded-brand border border-border bg-surface divide-y divide-border">
          {cart.items.map((line) => (
            <div key={line.id} className="p-3 flex gap-3 items-center">
              <div className="w-16 h-16 rounded-brand bg-surface-muted overflow-hidden flex-shrink-0">
                {line.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={line.imageUrl} alt="" className="w-full h-full object-cover" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <Link
                  href={`/p/${line.productSlug}`}
                  className="font-medium hover:underline block truncate"
                >
                  {line.productName}
                </Link>
                <div className="text-xs text-surface-fg/60">
                  {formatMoney(line.unitPrice)} each
                  {!line.inStock && ' · Out of stock'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setQuantity(line.variantId, Math.max(0, line.quantity - 1))}
                  className="w-7 h-7 rounded-brand border border-border hover:bg-surface-muted"
                  aria-label="Decrease"
                >
                  −
                </button>
                <span className="w-6 text-center text-sm tabular-nums">{line.quantity}</span>
                <button
                  onClick={() => setQuantity(line.variantId, line.quantity + 1)}
                  disabled={line.quantity >= line.maxAvailable}
                  className="w-7 h-7 rounded-brand border border-border hover:bg-surface-muted disabled:opacity-40"
                  aria-label="Increase"
                >
                  +
                </button>
              </div>
              <div className="w-20 text-right font-medium tabular-nums">
                {formatMoney(line.lineTotal)}
              </div>
              <button
                onClick={() => removeItem(line.variantId)}
                className="text-xs text-surface-fg/60 hover:text-red-600 ml-2"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      </div>

      <aside className="space-y-3 h-fit rounded-brand border border-border bg-surface p-4 sticky top-4">
        <h2 className="font-medium">Summary</h2>
        <div className="text-sm flex justify-between">
          <span>Subtotal ({cart.itemCount} items)</span>
          <span className="tabular-nums">{formatMoney(cart.subtotal)}</span>
        </div>
        <div className="text-xs text-surface-fg/60">
          Taxes and fees calculated at checkout.
        </div>
        <Link
          href="/checkout"
          className="block text-center px-4 py-2 rounded-brand bg-primary text-primary-fg"
        >
          Checkout
        </Link>
        <Link
          href="/c/produce"
          className="block text-center text-sm text-surface-fg/70 hover:text-primary"
        >
          Continue shopping
        </Link>
      </aside>
    </div>
  );
}
