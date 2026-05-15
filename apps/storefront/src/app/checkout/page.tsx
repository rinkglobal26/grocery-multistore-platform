'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useCart } from '@/components/cart-provider';
import { deliveryApi, ordersApi } from '@/lib/cart-client';
import { formatMoney } from '@groceryos/ui';
import type { DeliverySlotDto } from '@groceryos/types';

export default function CheckoutPage() {
  const { cart, sessionKey } = useCart();
  const router = useRouter();

  const [slots, setSlots] = useState<DeliverySlotDto[]>([]);
  const [slotId, setSlotId] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    deliveryApi
      .pickupSlots()
      .then((s) => {
        const available = s.filter((x) => x.available);
        setSlots(available);
        setSlotId(available[0]?.id ?? '');
      })
      .catch((e) => setError(String(e)));
  }, []);

  if (!cart || cart.items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center space-y-3">
        <h1 className="font-display text-2xl">Your cart is empty</h1>
        <Link href="/c/produce" className="text-primary underline">
          Find groceries
        </Link>
      </div>
    );
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    try {
      const order = await ordersApi.checkoutPickup({
        sessionKey,
        slotId,
        customer: {
          email: String(form.get('email') ?? ''),
          firstName: String(form.get('firstName') ?? ''),
          lastName: String(form.get('lastName') ?? ''),
          phone: String(form.get('phone') ?? '') || undefined,
        },
        customerNote: String(form.get('note') ?? '') || undefined,
      });
      router.push(`/confirmation/${order.id}`);
    } catch (e: any) {
      setError(e.message ?? String(e));
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="max-w-5xl mx-auto px-4 py-8 grid md:grid-cols-[1fr_340px] gap-8"
    >
      <div className="space-y-6">
        <header>
          <h1 className="font-display text-3xl">Checkout</h1>
          <p className="text-sm text-surface-fg/60">Pickup at the store. Pay at the counter.</p>
        </header>

        <section className="space-y-3">
          <h2 className="font-medium">Pickup time</h2>
          {slots.length === 0 ? (
            <p className="text-sm text-surface-fg/60">
              No pickup slots are available right now. Please check back soon.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {slots.slice(0, 12).map((s) => (
                <label
                  key={s.id}
                  className={
                    'cursor-pointer rounded-brand border p-2 text-sm transition ' +
                    (slotId === s.id
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:bg-surface-muted')
                  }
                >
                  <input
                    type="radio"
                    name="slot"
                    value={s.id}
                    checked={slotId === s.id}
                    onChange={() => setSlotId(s.id)}
                    className="sr-only"
                  />
                  <div className="font-medium">
                    {new Date(s.startsAt).toLocaleDateString(undefined, {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </div>
                  <div className="text-xs text-surface-fg/70">
                    {new Date(s.startsAt).toLocaleTimeString(undefined, {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                    {' – '}
                    {new Date(s.endsAt).toLocaleTimeString(undefined, {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </div>
                </label>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="font-medium">Your details</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field name="firstName" label="First name" required defaultValue="Sam" />
            <Field name="lastName" label="Last name" required defaultValue="Customer" />
            <Field name="email" label="Email" required type="email" defaultValue="sam@example.test" />
            <Field name="phone" label="Phone (optional)" type="tel" />
          </div>
          <label className="block text-sm">
            <span>Notes for the team (optional)</span>
            <textarea
              name="note"
              rows={2}
              className="mt-1 w-full px-3 py-2 rounded-brand border border-border bg-surface"
              placeholder="e.g. please choose ripe avocados"
            />
          </label>
        </section>

        {error && (
          <div className="rounded-brand border border-red-200 bg-red-50 text-red-700 p-3 text-sm">
            {error}
          </div>
        )}
      </div>

      <aside className="space-y-3 h-fit rounded-brand border border-border bg-surface p-4 sticky top-4">
        <h2 className="font-medium">Order summary</h2>
        <ul className="text-sm divide-y divide-border">
          {cart.items.map((l) => (
            <li key={l.id} className="py-1.5 flex justify-between gap-2">
              <span className="truncate">
                {l.quantity} × {l.productName}
              </span>
              <span className="tabular-nums">{formatMoney(l.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <div className="border-t border-border pt-3 flex justify-between text-sm">
          <span>Subtotal</span>
          <span className="tabular-nums">{formatMoney(cart.subtotal)}</span>
        </div>
        <div className="text-xs text-surface-fg/60">
          Tax (if applicable) is added at checkout. You pay at the counter when you pick up.
        </div>
        <button
          type="submit"
          disabled={busy || !slotId || cart.items.length === 0}
          className="w-full px-4 py-2 rounded-brand bg-primary text-primary-fg disabled:opacity-60"
        >
          {busy ? 'Placing order…' : 'Place pickup order'}
        </button>
      </aside>
    </form>
  );
}

function Field({
  name,
  label,
  required,
  type = 'text',
  defaultValue,
}: {
  name: string;
  label: string;
  required?: boolean;
  type?: string;
  defaultValue?: string;
}) {
  return (
    <label className="block text-sm">
      <span>{label}</span>
      <input
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        className="mt-1 w-full px-3 py-2 rounded-brand border border-border bg-surface"
      />
    </label>
  );
}
