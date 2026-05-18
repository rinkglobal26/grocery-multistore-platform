'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useCart } from '@/components/cart-provider';
import { deliveryApi, ordersApi } from '@/lib/cart-client';
import { formatMoney } from '@groceryos/ui';
import { StripePaymentForm } from '@/components/payment-form';
import type {
  DeliverySlotDto,
  OrderWithPaymentDto,
  PaymentMethodDto,
  StoreDto,
} from '@groceryos/types';

interface Props {
  store?: StoreDto;
}

export default function CheckoutPage() {
  const { cart, sessionKey, refresh } = useCart();
  const router = useRouter();

  const [store, setStore] = useState<StoreDto | null>(null);
  const [slots, setSlots] = useState<DeliverySlotDto[]>([]);
  const [slotId, setSlotId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodDto>('pay_at_pickup');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orderResult, setOrderResult] = useState<OrderWithPaymentDto | null>(null);

  useEffect(() => {
    // Pickup slots
    deliveryApi
      .pickupSlots()
      .then((s) => {
        const available = s.filter((x) => x.available);
        setSlots(available);
        setSlotId(available[0]?.id ?? '');
      })
      .catch((e) => setError(String(e)));

    // Store payment-methods config (from /api/* proxy → /v1/stores/<slug>)
    const slug = window.location.hostname.split('.')[0];
    fetch(`/api/stores/${slug}`)
      .then((r) => r.json())
      .then((s: StoreDto) => {
        setStore(s);
        // Default the radio choice to whichever method is enabled,
        // preferring card if both are on.
        if (s.paymentMethods.card) setPaymentMethod('card');
        else if (s.paymentMethods.payAtPickup) setPaymentMethod('pay_at_pickup');
      })
      .catch(() => {});
  }, []);

  // After successful card payment, Stripe redirects to /confirmation/<id> —
  // we don't need to handle the success state on this page. If we ever
  // arrive here with an orderResult AND card mode, render the PaymentElement.

  if (!cart || cart.items.length === 0) {
    if (orderResult && orderResult.payment) {
      // Cart was just cleared by the order creation; that's fine — fall through
      // to the payment-element stage.
    } else {
      return (
        <div className="max-w-3xl mx-auto px-4 py-12 text-center space-y-3">
          <h1 className="font-display text-2xl">Your cart is empty</h1>
          <Link href="/c/produce" className="text-primary underline">
            Find groceries
          </Link>
        </div>
      );
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    try {
      const result = await ordersApi.checkoutPickup({
        sessionKey,
        slotId,
        paymentMethod,
        customer: {
          email: String(form.get('email') ?? ''),
          firstName: String(form.get('firstName') ?? ''),
          lastName: String(form.get('lastName') ?? ''),
          phone: String(form.get('phone') ?? '') || undefined,
        },
        customerNote: String(form.get('note') ?? '') || undefined,
      });
      if (result.payment) {
        // Card mode — render PaymentElement; refresh cart (it's been cleared)
        await refresh();
        setOrderResult(result);
        setBusy(false);
      } else {
        // Pay-at-pickup — order is confirmed; go straight to confirmation
        router.push(`/confirmation/${result.order.id}`);
      }
    } catch (e: any) {
      setError(e.message ?? String(e));
      setBusy(false);
    }
  }

  // -----------------------------------------------------------------------
  // Card payment stage: order created, Stripe Elements collects the card.
  // -----------------------------------------------------------------------
  if (orderResult && orderResult.payment) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
        <header>
          <h1 className="font-display text-3xl">Pay for your order</h1>
          <p className="text-sm text-surface-fg/70">
            Order <span className="font-medium">{orderResult.order.number}</span> is reserved for
            you. Complete payment to confirm.
          </p>
        </header>
        <div className="rounded-brand border border-border bg-surface p-4">
          <StripePaymentForm
            order={orderResult.order}
            clientSecret={orderResult.payment.clientSecret}
            publishableKey={orderResult.payment.publishableKey}
            stripeAccountId={orderResult.payment.stripeAccountId}
          />
        </div>
        <p className="text-xs text-surface-fg/60 text-center">
          Cancelling? Your items will be released after a few minutes.
        </p>
      </div>
    );
  }

  // -----------------------------------------------------------------------
  // Default stage: pickup slot + customer info + payment method
  // -----------------------------------------------------------------------
  const offerCard = store?.paymentMethods.card ?? false;
  const offerPickup = store?.paymentMethods.payAtPickup ?? true;
  const onlyOne = (offerCard ? 1 : 0) + (offerPickup ? 1 : 0) === 1;

  return (
    <form
      onSubmit={onSubmit}
      className="max-w-5xl mx-auto px-4 py-8 grid md:grid-cols-[1fr_340px] gap-8"
    >
      <div className="space-y-6">
        <header>
          <h1 className="font-display text-3xl">Checkout</h1>
          <p className="text-sm text-surface-fg/60">Pickup at the store.</p>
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

        <section className="space-y-3">
          <h2 className="font-medium">Payment</h2>
          {!offerCard && !offerPickup && (
            <p className="text-sm text-red-700">
              This store is not currently accepting online orders.
            </p>
          )}
          <div className="space-y-2">
            {offerCard && (
              <PaymentOption
                id="pm-card"
                checked={paymentMethod === 'card'}
                onChange={() => setPaymentMethod('card')}
                title="Pay online with card"
                hint="Visa, Mastercard, Amex, Apple Pay, Google Pay — collected on the next step."
                disabled={onlyOne}
              />
            )}
            {offerPickup && (
              <PaymentOption
                id="pm-pickup"
                checked={paymentMethod === 'pay_at_pickup'}
                onChange={() => setPaymentMethod('pay_at_pickup')}
                title="Pay at pickup"
                hint="Pay by card or cash at the counter when you collect your order."
                disabled={onlyOne}
              />
            )}
          </div>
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
          {cart!.items.map((l) => (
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
          <span className="tabular-nums">{formatMoney(cart!.subtotal)}</span>
        </div>
        <div className="text-xs text-surface-fg/60">
          Tax (if applicable) added at checkout.
        </div>
        <button
          type="submit"
          disabled={busy || !slotId || cart!.items.length === 0 || (!offerCard && !offerPickup)}
          className="w-full px-4 py-2 rounded-brand bg-primary text-primary-fg disabled:opacity-60"
        >
          {busy
            ? 'Placing order…'
            : paymentMethod === 'card'
              ? 'Continue to payment'
              : 'Place pickup order'}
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

function PaymentOption({
  id,
  checked,
  onChange,
  title,
  hint,
  disabled,
}: {
  id: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  hint: string;
  disabled?: boolean;
}) {
  return (
    <label
      htmlFor={id}
      className={
        'block cursor-pointer rounded-brand border p-3 transition ' +
        (checked
          ? 'border-primary bg-primary/5'
          : 'border-border hover:bg-surface-muted') +
        (disabled ? ' opacity-80 cursor-default' : '')
      }
    >
      <div className="flex items-center gap-3">
        <input
          id={id}
          type="radio"
          checked={checked}
          onChange={onChange}
          className="accent-primary"
        />
        <div>
          <div className="font-medium">{title}</div>
          <div className="text-xs text-surface-fg/70">{hint}</div>
        </div>
      </div>
    </label>
  );
}
