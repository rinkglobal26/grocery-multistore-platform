'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { StripeStatusDto, StoreDto } from '@groceryos/types';

interface Props {
  status: StripeStatusDto;
  paymentMethods: StoreDto['paymentMethods'];
  onboardAction: () => Promise<{ url: string }>;
  setPaymentMethodsAction: (input: {
    payAtPickup: boolean;
    card: boolean;
  }) => Promise<StripeStatusDto>;
}

export function StripeConnectCard({
  status,
  paymentMethods,
  onboardAction,
  setPaymentMethodsAction,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function startOnboarding() {
    setError(null);
    startTransition(async () => {
      try {
        const { url } = await onboardAction();
        window.location.href = url;
      } catch (e: any) {
        setError(e.message ?? String(e));
      }
    });
  }

  function toggle(field: 'card' | 'payAtPickup', value: boolean) {
    setError(null);
    startTransition(async () => {
      try {
        await setPaymentMethodsAction({
          card: field === 'card' ? value : paymentMethods.card,
          payAtPickup: field === 'payAtPickup' ? value : paymentMethods.payAtPickup,
        });
        router.refresh();
      } catch (e: any) {
        setError(e.message ?? String(e));
      }
    });
  }

  const requirementsLeft = status.requirementsDue.length;

  return (
    <section className="rounded-brand border border-border bg-surface p-5 space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-medium">Stripe Connect</h2>
          <p className="text-sm text-surface-fg/60 mt-0.5">
            Accept card payments online. Funds settle directly to your bank account; we take a
            small platform fee on each transaction.
          </p>
        </div>
        <StatusPill status={status} />
      </header>

      {!status.connected && (
        <div className="space-y-3">
          <p className="text-sm">
            You haven&apos;t connected a Stripe account yet. Connect one to start taking card
            payments for online pickup orders.
          </p>
          <button
            onClick={startOnboarding}
            disabled={pending}
            className="px-4 py-2 rounded-brand bg-primary text-primary-fg disabled:opacity-60"
          >
            {pending ? 'Starting…' : 'Connect Stripe'}
          </button>
        </div>
      )}

      {status.connected && !status.chargesEnabled && (
        <div className="space-y-3">
          <div className="rounded-brand bg-amber-50 border border-amber-200 text-amber-800 p-3 text-sm">
            Your Stripe account is connected but onboarding isn&apos;t complete yet.
            {requirementsLeft > 0 && (
              <> Stripe is still waiting on {requirementsLeft} item
                {requirementsLeft === 1 ? '' : 's'}.</>
            )}
          </div>
          <button
            onClick={startOnboarding}
            disabled={pending}
            className="px-4 py-2 rounded-brand bg-primary text-primary-fg disabled:opacity-60"
          >
            {pending ? 'Loading…' : 'Continue onboarding'}
          </button>
        </div>
      )}

      {status.connected && status.chargesEnabled && (
        <div className="rounded-brand bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 text-sm">
          Connected as <code className="font-mono text-xs">{status.accountId}</code>. Charges and
          payouts are enabled.
        </div>
      )}

      <div className="space-y-2 pt-2">
        <h3 className="font-medium text-sm">Accepted payment methods at checkout</h3>
        <Toggle
          label="Pay online with card"
          hint={
            !status.chargesEnabled
              ? 'Complete Stripe onboarding first to enable this.'
              : 'Customers pay via Stripe at checkout. Funds go directly to your account.'
          }
          checked={paymentMethods.card}
          disabled={pending || !status.chargesEnabled}
          onChange={(v) => toggle('card', v)}
        />
        <Toggle
          label="Pay at pickup"
          hint="Customer pays by card or cash at the counter when they collect the order."
          checked={paymentMethods.payAtPickup}
          disabled={pending}
          onChange={(v) => toggle('payAtPickup', v)}
        />
      </div>

      {error && (
        <div className="rounded-brand bg-red-50 border border-red-200 text-red-700 p-3 text-sm">
          {error}
        </div>
      )}
    </section>
  );
}

function StatusPill({ status }: { status: StripeStatusDto }) {
  if (!status.connected) {
    return (
      <span className="text-xs px-2 py-1 rounded-full bg-surface-muted text-surface-fg/70">
        Not connected
      </span>
    );
  }
  if (!status.chargesEnabled) {
    return (
      <span className="text-xs px-2 py-1 rounded-full bg-amber-100 text-amber-700">
        Action needed
      </span>
    );
  }
  return (
    <span className="text-xs px-2 py-1 rounded-full bg-emerald-100 text-emerald-700">Live</span>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={
        'flex items-start gap-3 text-sm cursor-pointer p-2 -mx-2 rounded-brand ' +
        (disabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-surface-muted')
      }
    >
      <span
        className={
          'relative inline-block w-10 h-6 rounded-full transition-colors flex-shrink-0 mt-0.5 ' +
          (checked ? 'bg-primary' : 'bg-surface-muted')
        }
      >
        <input
          type="checkbox"
          className="sr-only"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          disabled={disabled}
        />
        <span
          className={
            'absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ' +
            (checked ? 'translate-x-[18px]' : 'translate-x-0.5')
          }
        />
      </span>
      <span>
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-xs text-surface-fg/60 mt-0.5">{hint}</span>}
      </span>
    </label>
  );
}
