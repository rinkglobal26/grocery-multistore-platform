'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';

export function ArchiveButton({
  productId,
  archiveAction,
}: {
  productId: string;
  archiveAction: (id: string) => Promise<void>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      disabled={pending}
      onClick={() => {
        if (!confirm('Archive this product? It will be hidden from the storefront. Past orders remain intact.')) return;
        startTransition(async () => {
          await archiveAction(productId);
          router.push('/catalog');
        });
      }}
      className="px-3 py-1.5 rounded-brand border border-red-300 text-red-700 text-sm disabled:opacity-60"
    >
      {pending ? 'Archiving…' : 'Archive'}
    </button>
  );
}
