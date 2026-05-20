import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/api';
import type {
  CommitImportDto,
  CommitImportInput,
  ImportStagingRowDto,
  ImportSubmissionDto,
  MappedProductRow,
} from '@groceryos/types';
import { ImportReviewClient } from './review-client';

async function parseAction(submissionId: string) {
  'use server';
  await adminApi<{ filesParsed: number; rowsCreated: number }>(
    `/admin/imports/${submissionId}/parse`,
    { init: { method: 'POST' } },
  );
  revalidatePath(`/platform/imports/${submissionId}`);
}

async function markReadyAction(submissionId: string) {
  'use server';
  await adminApi<{ ready: number; errors: number }>(
    `/admin/imports/${submissionId}/mark-ready`,
    { init: { method: 'POST' } },
  );
  revalidatePath(`/platform/imports/${submissionId}`);
}

async function editRowAction(
  submissionId: string,
  rowId: string,
  patch: Partial<MappedProductRow> & { skipped?: boolean },
) {
  'use server';
  const r = await adminApi<ImportStagingRowDto>(
    `/admin/imports/${submissionId}/rows/${rowId}`,
    { init: { method: 'PATCH', body: JSON.stringify(patch) } },
  );
  revalidatePath(`/platform/imports/${submissionId}`);
  return r;
}

async function commitAction(submissionId: string, input: CommitImportInput) {
  'use server';
  const res = await adminApi<CommitImportDto>(
    `/admin/imports/${submissionId}/commit`,
    { init: { method: 'POST', body: JSON.stringify(input) } },
  );
  revalidatePath(`/platform/imports/${submissionId}`);
  revalidatePath('/platform/imports');
  return res;
}

export default async function ImportDetailPage({ params }: { params: { id: string } }) {
  const data = await adminApi<{
    submission: ImportSubmissionDto;
    rows: ImportStagingRowDto[];
  }>(`/admin/imports/${params.id}`).catch(() => null);

  if (!data) {
    return (
      <AdminShell>
        <p className="text-surface-fg/60">Submission not found.</p>
      </AdminShell>
    );
  }

  const { submission, rows } = data;

  return (
    <AdminShell>
      <header className="mb-6">
        <Link href="/platform/imports" className="text-sm text-surface-fg/60 hover:underline">
          ← All submissions
        </Link>
        <h1 className="font-display text-2xl mt-1">{submission.storeName}</h1>
        <div className="text-sm text-surface-fg/60">
          {submission.contactName} · {submission.contactEmail}
          {submission.contactPhone && ` · ${submission.contactPhone}`}
          {' · submitted '}
          {new Date(submission.createdAt).toLocaleString()}
        </div>
        {submission.notes && (
          <div className="mt-3 rounded-brand bg-surface-muted border border-border p-3 text-sm">
            <span className="font-medium">Notes from owner: </span>
            {submission.notes}
          </div>
        )}
      </header>

      <section className="rounded-brand border border-border bg-surface p-4 mb-6">
        <h2 className="font-medium mb-3">Uploaded files</h2>
        <div className="grid gap-2">
          {submission.files.map((f) => (
            <div
              key={f.id}
              className="flex items-center justify-between gap-3 p-2 rounded-brand bg-surface-muted text-sm"
            >
              <div className="min-w-0 flex-1 truncate">
                <a
                  href={f.publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium hover:underline"
                >
                  {f.filename}
                </a>
                <div className="text-xs text-surface-fg/60">
                  {f.kind} · {(f.sizeBytes / 1024).toFixed(0)} KB
                  {f.parsedRowCount > 0 && ` · ${f.parsedRowCount} rows parsed`}
                </div>
                {f.parserNote && (
                  <div className="text-xs text-amber-700 mt-0.5">{f.parserNote}</div>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <form action={async () => { 'use server'; await parseAction(params.id); }}>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-brand bg-primary text-primary-fg text-sm"
            >
              {submission.rowCounts.total > 0 ? 'Re-parse files' : 'Parse files'}
            </button>
          </form>
          {submission.rowCounts.total > 0 && (
            <form action={async () => { 'use server'; await markReadyAction(params.id); }}>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-brand border border-border text-sm"
              >
                Validate &amp; mark ready
              </button>
            </form>
          )}
        </div>
      </section>

      <ImportReviewClient
        submissionId={params.id}
        submission={submission}
        rows={rows}
        editRowAction={editRowAction}
        commitAction={commitAction}
      />
    </AdminShell>
  );
}
