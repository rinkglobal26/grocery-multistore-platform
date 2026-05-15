'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';

interface Props {
  variantId: string;
  currentQty: number;
  adjustAction: (variantId: string, delta: number, reason: string) => Promise<void>;
}

export function AdjustForm({ variantId, currentQty, adjustAction }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const delta = Number(f.get('delta'));
    const reason = String(f.get('reason') ?? 'manual');
    if (!Number.isInteger(delta) || delta === 0) {
      setError('Enter a non-zero integer (positive to add, negative to remove)');
      return;
    }
    startTransition(async () => {
      try {
        await adjustAction(variantId, delta, reason);
        router.refresh();
        setOpen(false);
      } catch (e: any) {
        setError(e.message ?? String(e));
      }
    });
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="text-primary text-xs hover:underline"
      >
        Adjust
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="flex items-center gap-2">
      <input
        name="delta"
        type="number"
        placeholder="±qty"
        className="w-20 px-2 py-1 text-sm rounded-brand border border-border"
        autoFocus
      />
      <select
        name="reason"
        defaultValue="manual"
        className="px-2 py-1 text-sm rounded-brand border border-border bg-surface"
      >
        <option value="received">Received</option>
        <option value="shrink">Shrink</option>
        <option value="transfer">Transfer</option>
        <option value="manual">Manual</option>
      </select>
      <button
        type="submit"
        disabled={pending}
        className="px-2 py-1 text-xs rounded-brand bg-primary text-primary-fg disabled:opacity-60"
      >
        Save
      </button>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="text-xs text-surface-fg/60"
      >
        Cancel
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </form>
  );
}
