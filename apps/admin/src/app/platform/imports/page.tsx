import Link from 'next/link';
import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/api';
import type { ImportSubmissionDto } from '@groceryos/types';

export default async function ImportsListPage() {
  const submissions = await adminApi<ImportSubmissionDto[]>('/admin/imports').catch(
    () => [] as ImportSubmissionDto[],
  );

  return (
    <AdminShell>
      <header className="mb-6">
        <h1 className="font-display text-2xl">Catalog import queue</h1>
        <p className="text-sm text-surface-fg/60">
          Submissions from prospective stores. Parse the files, clean the rows, commit into a real
          store.
        </p>
      </header>

      <div className="rounded-brand border border-border bg-surface overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-surface-muted text-left text-xs uppercase tracking-wider text-surface-fg/60">
            <tr>
              <th className="p-3">Store</th>
              <th className="p-3">Contact</th>
              <th className="p-3">Files</th>
              <th className="p-3">Rows</th>
              <th className="p-3">Status</th>
              <th className="p-3">Submitted</th>
            </tr>
          </thead>
          <tbody>
            {submissions.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-surface-fg/50 text-center">
                  No submissions yet. Share the intake URL with a store:{' '}
                  <code className="font-mono text-xs">/onboard</code>
                </td>
              </tr>
            )}
            {submissions.map((s) => (
              <tr key={s.id} className="border-t border-border hover:bg-surface-muted/50">
                <td className="p-3">
                  <Link
                    href={`/platform/imports/${s.id}`}
                    className="font-medium hover:underline"
                  >
                    {s.storeName}
                  </Link>
                </td>
                <td className="p-3">
                  <div>{s.contactName}</div>
                  <div className="text-xs text-surface-fg/60">{s.contactEmail}</div>
                </td>
                <td className="p-3">
                  {s.files.length}{' '}
                  <span className="text-xs text-surface-fg/60">
                    ({s.files.map((f) => f.kind).join(', ')})
                  </span>
                </td>
                <td className="p-3 text-xs">
                  <span className="tabular-nums">{s.rowCounts.total}</span> total
                  {s.rowCounts.ready > 0 && (
                    <span className="ml-1 text-emerald-700">· {s.rowCounts.ready} ready</span>
                  )}
                  {s.rowCounts.error > 0 && (
                    <span className="ml-1 text-amber-700">· {s.rowCounts.error} err</span>
                  )}
                </td>
                <td className="p-3">
                  <StatusBadge status={s.status} />
                </td>
                <td className="p-3 text-xs text-surface-fg/70">
                  {new Date(s.createdAt).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

function StatusBadge({ status }: { status: ImportSubmissionDto['status'] }) {
  const cls = {
    new: 'bg-blue-100 text-blue-700',
    in_review: 'bg-blue-100 text-blue-700',
    cleaning: 'bg-amber-100 text-amber-700',
    ready_to_import: 'bg-emerald-100 text-emerald-700',
    imported: 'bg-surface-muted text-surface-fg/60',
    rejected: 'bg-red-100 text-red-700',
    archived: 'bg-surface-muted text-surface-fg/60',
  }[status];
  return <span className={`text-xs px-2 py-0.5 rounded-full ${cls}`}>{status}</span>;
}
