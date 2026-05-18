'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import type { OrderDto } from '@groceryos/types';
import { formatMoney } from '@groceryos/ui';

interface Props {
  order: OrderDto;
  clientSecret: string;
  publishableKey: string;
  stripeAccountId: string;
}

/**
 * Wraps PaymentElement in Stripe's <Elements> provider, scoped to the
 * connected account so Express dashboards and saved cards behave correctly.
 *
 * The Stripe object is keyed by (publishableKey + stripeAccountId) — we
 * re-create it if either changes so a customer switching between stores
 * in the same browser session doesn't see stale state.
 */
export function StripePaymentForm(props: Props) {
  const [stripePromise, setStripePromise] = useState<Promise<Stripe | null> | null>(null);

  useEffect(() => {
    setStripePromise(
      loadStripe(props.publishableKey, { stripeAccount: props.stripeAccountId }),
    );
  }, [props.publishableKey, props.stripeAccountId]);

  if (!stripePromise) {
    return <div className="text-sm text-surface-fg/60">Loading payment form…</div>;
  }

  return (
    <Elements
      stripe={stripePromise}
      options={{
        clientSecret: props.clientSecret,
        appearance: { theme: 'stripe' },
      }}
    >
      <InnerForm order={props.order} />
    </Elements>
  );
}

function InnerForm({ order }: { order: OrderDto }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true);
    setError(null);
    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/confirmation/${order.id}`,
      },
    });
    // If we get here, there was an immediate error (validation or card
    // declined). On 3DS / redirect-required flows Stripe takes over.
    if (error) {
      setError(error.message ?? 'Payment failed');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <PaymentElement options={{ layout: 'tabs' }} />
      {error && (
        <div className="rounded-brand border border-red-200 bg-red-50 text-red-700 p-3 text-sm">
          {error}
        </div>
      )}
      <button
        type="submit"
        disabled={!stripe || busy}
        className="w-full px-4 py-2 rounded-brand bg-primary text-primary-fg disabled:opacity-60"
      >
        {busy ? 'Processing…' : `Pay ${formatMoney(order.total)}`}
      </button>
      <p className="text-xs text-surface-fg/60 text-center">
        Your card is charged by {order.customer.firstName ?? ''}&apos;s grocer directly. We never see
        your card details.
      </p>
    </form>
  );
}
