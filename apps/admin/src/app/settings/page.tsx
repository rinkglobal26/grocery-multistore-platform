import { AdminShell } from '@/components/admin-shell';
import { listModules } from '@groceryos/modules';
import { adminApi } from '@/lib/api';

interface Store {
  id: string;
  slug: string;
  name: string;
  enabledModules: string[];
}

export default async function SettingsPage() {
  const store = await adminApi<Store>(`/stores/greenmart`).catch(() => null);
  const enabled = new Set(store?.enabledModules ?? []);

  return (
    <AdminShell>
      <header className="mb-6">
        <h1 className="font-display text-2xl">Settings</h1>
        <p className="text-sm text-surface-fg/60">Manage your store, branding, and modules.</p>
      </header>

      <section className="space-y-3">
        <h2 className="font-medium">Modules</h2>
        <div className="grid md:grid-cols-2 gap-3">
          {listModules().map((m) => {
            const on = enabled.has(m.key);
            return (
              <div key={m.key} className="rounded-brand border border-border p-4">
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
                      (on ? 'bg-emerald-100 text-emerald-700' : 'bg-surface-muted text-surface-fg/60')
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
    </AdminShell>
  );
}
