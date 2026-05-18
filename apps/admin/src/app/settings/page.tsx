import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { AdminShell } from '@/components/admin-shell';
import { listModules } from '@groceryos/modules';
import { adminApi } from '@/lib/api';
import { StripeConnectCard } from './stripe-connect';
import type { StoreDto, StripeStatusDto, StripeOnboardingLinkDto } from '@groceryos/types';

const FALLBACK_STATUS: StripeStatusDto = {
  connected: false,
  accountId: null,
  chargesEnabled: false,
  payoutsEnabled: false,
  detailsSubmitted: false,
  requirementsDue: [],
  paymentMode: 'pay_at_pickup',
};

async function onboardAction() {
  'use server';
  const slug = cookies().get('goss_store')?.value ?? '';
  const adminBase = process.env.ADMIN_BASE_URL ?? 'http://admin.localhost:3001';
  const link = await adminApi<StripeOnboardingLinkDto>('/stores/stripe/onboarding', {
    init: {
      method: 'POST',
      body: JSON.stringify({ returnUrl: `${adminBase}/settings?stripe=return&slug=${slug}` }),
    },
  });
  return { url: link.url };
}

async function setPaymentMethodsAction(input: { payAtPickup: boolean; card: boolean }) {
  'use server';
  const status = await adminApi<StripeStatusDto>('/stores/stripe/payment-methods', {
    init: { method: 'POST', body: JSON.stringify(input) },
  });
  revalidatePath('/settings');
  return status;
}

export default async function SettingsPage() {
  const slug = cookies().get('goss_store')?.value ?? 'greenmart';
  const [store, status] = await Promise.all([
    adminApi<StoreDto>(`/stores/${slug}`).catch(() => null),
    adminApi<StripeStatusDto>('/stores/stripe/status').catch(() => FALLBACK_STATUS),
  ]);
  const enabled = new Set(store?.enabledModules ?? []);

  return (
    <AdminShell>
      <header className="mb-6">
        <h1 className="font-display text-2xl">Settings</h1>
        <p className="text-sm text-surface-fg/60">Manage your store, payments, and modules.</p>
      </header>

      <div className="space-y-8">
        {store && (
          <StripeConnectCard
            status={status}
            paymentMethods={store.paymentMethods}
            onboardAction={onboardAction}
            setPaymentMethodsAction={setPaymentMethodsAction}
          />
        )}

        <section className="space-y-3">
          <h2 className="font-medium">Modules</h2>
          <div className="grid md:grid-cols-2 gap-3">
            {listModules().map((m) => {
              const on = enabled.has(m.key);
              return (
                <div key={m.key} className="rounded-brand border border-border p-4 bg-surface">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium">{m.name}</div>
                      <div className="text-xs text-surface-fg/60 mt-0.5">
                        {m.status === 'ga' ? 'Generally available' : m.status}
                        {' · '}
                        {m.monthlyPriceCents === 0
                          ? 'Included'
                          : `$${(m.monthlyPriceCents / 100).toFixed(0)}/mo`}
                      </div>
                    </div>
                    <span
                      className={
                        'text-xs px-2 py-0.5 rounded-full ' +
                        (on
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-surface-muted text-surface-fg/60')
                      }
                    >
                      {on ? 'On' : 'Off'}
                    </span>
                  </div>
                  <p className="text-sm text-surface-fg/80 mt-2">{m.summary}</p>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </AdminShell>
  );
}
