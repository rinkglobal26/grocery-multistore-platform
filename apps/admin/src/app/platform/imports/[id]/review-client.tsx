'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type {
  CommitImportDto,
  CommitImportInput,
  ImportStagingRowDto,
  ImportSubmissionDto,
  MappedProductRow,
  UnitOfMeasureDto,
} from '@groceryos/types';

interface Props {
  submissionId: string;
  submission: ImportSubmissionDto;
  rows: ImportStagingRowDto[];
  editRowAction: (
    submissionId: string,
    rowId: string,
    patch: Partial<MappedProductRow> & { skipped?: boolean },
  ) => Promise<ImportStagingRowDto>;
  commitAction: (submissionId: string, input: CommitImportInput) => Promise<CommitImportDto>;
}

const UNITS: UnitOfMeasureDto[] = ['each', 'lb', 'oz', 'kg', 'g', 'pack'];

export function ImportReviewClient({
  submissionId,
  submission,
  rows,
  editRowAction,
  commitAction,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [filter, setFilter] = useState<'all' | 'ready' | 'error' | 'mapped'>('all');
  const [commitResult, setCommitResult] = useState<CommitImportDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newStoreSlug, setNewStoreSlug] = useState(
    submission.storeName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, ''),
  );

  const filtered = rows.filter((r) => filter === 'all' || r.status === filter);

  function patchRow(rowId: string, patch: Partial<MappedProductRow> & { skipped?: boolean }) {
    setError(null);
    startTransition(async () => {
      try {
        await editRowAction(submissionId, rowId, patch);
        router.refresh();
      } catch (e: any) {
        setError(e.message ?? String(e));
      }
    });
  }

  function commit() {
    setError(null);
    startTransition(async () => {
      try {
        const res = await commitAction(submissionId, {
          targetStoreId: null,
          newStoreSlug,
        });
        setCommitResult(res);
        router.refresh();
      } catch (e: any) {
        setError(e.message ?? String(e));
      }
    });
  }

  if (commitResult) {
    return (
      <section className="rounded-brand border border-emerald-200 bg-emerald-50 p-6 text-center space-y-3">
        <div className="text-4xl">✅</div>
        <h2 className="font-display text-xl text-emerald-800">Imported into {commitResult.storeSlug}</h2>
        <p className="text-sm text-emerald-700">
          {commitResult.productsCreated} products created
          {commitResult.rowsErrored > 0 && `, ${commitResult.rowsErrored} rows errored`}
        </p>
        <div className="flex justify-center gap-3 text-sm">
          <a
            href={`http://${commitResult.storeSlug}.localhost:3000`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-brand bg-primary text-primary-fg"
          >
            Open storefront
          </a>
          <a
            href="/platform/imports"
            className="px-3 py-1.5 rounded-brand border border-emerald-300 text-emerald-800"
          >
            Back to queue
          </a>
        </div>
      </section>
    );
  }

  if (rows.length === 0) {
    return (
      <section className="rounded-brand border border-border bg-surface p-6 text-center text-surface-fg/60">
        <p>No rows parsed yet. Click <em>Parse files</em> above to extract product rows from the uploaded spreadsheets.</p>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <header className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-2 text-sm">
          <FilterTab label={`All (${rows.length})`} active={filter === 'all'} onClick={() => setFilter('all')} />
          <FilterTab
            label={`Ready (${submission.rowCounts.ready})`}
            active={filter === 'ready'}
            onClick={() => setFilter('ready')}
          />
          <FilterTab
            label={`Errors (${submission.rowCounts.error})`}
            active={filter === 'error'}
            onClick={() => setFilter('error')}
          />
          <FilterTab
            label="Needs mapping"
            active={filter === 'mapped'}
            onClick={() => setFilter('mapped')}
          />
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-surface-fg/60">New store slug:</span>
          <input
            value={newStoreSlug}
            onChange={(e) => setNewStoreSlug(e.target.value)}
            className="px-2 py-1 rounded-brand border border-border text-sm font-mono w-44"
          />
          <button
            type="button"
            disabled={pending || submission.rowCounts.ready === 0}
            onClick={commit}
            className="px-3 py-1.5 rounded-brand bg-primary text-primary-fg text-sm disabled:opacity-50"
          >
            {pending ? 'Working…' : `Commit ${submission.rowCounts.ready} rows`}
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-brand border border-red-200 bg-red-50 text-red-700 p-3 text-sm">
          {error}
        </div>
      )}

      <div className="rounded-brand border border-border bg-surface overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-surface-muted text-left text-xs uppercase tracking-wider text-surface-fg/60">
            <tr>
              <th className="p-2 w-12">#</th>
              <th className="p-2 min-w-[200px]">Name</th>
              <th className="p-2">Brand</th>
              <th className="p-2">Category</th>
              <th className="p-2">Unit</th>
              <th className="p-2 text-right">Price ($)</th>
              <th className="p-2 text-right">Stock</th>
              <th className="p-2">Status</th>
              <th className="p-2"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <RowEditor key={row.id} row={row} disabled={pending} onPatch={patchRow} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function FilterTab({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        'px-3 py-1.5 rounded-brand ' +
        (active ? 'bg-primary text-primary-fg' : 'bg-surface-muted hover:bg-border')
      }
    >
      {label}
    </button>
  );
}

function RowEditor({
  row,
  disabled,
  onPatch,
}: {
  row: ImportStagingRowDto;
  disabled: boolean;
  onPatch: (rowId: string, patch: Partial<MappedProductRow> & { skipped?: boolean }) => void;
}) {
  const m = row.mappedJson;
  const [local, setLocal] = useState({
    name: m.name ?? '',
    brand: m.brand ?? '',
    categorySlug: m.categorySlug ?? '',
    unitOfMeasure: m.unitOfMeasure ?? 'each',
    priceDollars: typeof m.priceCents === 'number' ? (m.priceCents / 100).toFixed(2) : '',
    initialStock: m.initialStock ?? 0,
  });
  const isError = row.status === 'error';
  const isReady = row.status === 'ready';
  const isImported = row.status === 'imported';
  const isSkipped = row.status === 'skipped';

  function commitChanges() {
    const priceCents = Math.round(Number(local.priceDollars) * 100);
    onPatch(row.id, {
      name: local.name.trim(),
      brand: local.brand.trim() || undefined,
      categorySlug:
        local.categorySlug.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || undefined,
      unitOfMeasure: local.unitOfMeasure as UnitOfMeasureDto,
      priceCents: Number.isFinite(priceCents) ? priceCents : 0,
      initialStock: Number(local.initialStock) || 0,
    });
  }

  return (
    <tr
      className={
        'border-t border-border ' +
        (isError ? 'bg-red-50/40' : isSkipped ? 'opacity-40' : isImported ? 'opacity-70' : '')
      }
    >
      <td className="p-2 text-xs text-surface-fg/60">{row.rowIndex}</td>
      <td className="p-2">
        <input
          value={local.name}
          onChange={(e) => setLocal({ ...local, name: e.target.value })}
          onBlur={commitChanges}
          disabled={disabled || isImported || isSkipped}
          className="w-full px-2 py-1 rounded-brand border border-border bg-surface"
          placeholder="Product name"
        />
        {row.errorMessage && (
          <div className="text-xs text-red-700 mt-0.5">{row.errorMessage}</div>
        )}
      </td>
      <td className="p-2">
        <input
          value={local.brand}
          onChange={(e) => setLocal({ ...local, brand: e.target.value })}
          onBlur={commitChanges}
          disabled={disabled || isImported || isSkipped}
          className="w-32 px-2 py-1 rounded-brand border border-border bg-surface"
        />
      </td>
      <td className="p-2">
        <input
          value={local.categorySlug}
          onChange={(e) => setLocal({ ...local, categorySlug: e.target.value })}
          onBlur={commitChanges}
          disabled={disabled || isImported || isSkipped}
          className="w-28 px-2 py-1 rounded-brand border border-border bg-surface font-mono text-xs"
          placeholder="produce"
        />
      </td>
      <td className="p-2">
        <select
          value={local.unitOfMeasure}
          onChange={(e) => {
            const v = e.target.value as UnitOfMeasureDto;
            setLocal({ ...local, unitOfMeasure: v });
            onPatch(row.id, { unitOfMeasure: v });
          }}
          disabled={disabled || isImported || isSkipped}
          className="px-2 py-1 rounded-brand border border-border bg-surface"
        >
          {(['each', 'lb', 'oz', 'kg', 'g', 'pack'] as UnitOfMeasureDto[]).map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
      </td>
      <td className="p-2 text-right">
        <input
          type="number"
          step="0.01"
          value={local.priceDollars}
          onChange={(e) => setLocal({ ...local, priceDollars: e.target.value })}
          onBlur={commitChanges}
          disabled={disabled || isImported || isSkipped}
          className="w-20 px-2 py-1 rounded-brand border border-border bg-surface text-right tabular-nums"
        />
      </td>
      <td className="p-2 text-right">
        <input
          type="number"
          value={local.initialStock}
          onChange={(e) => setLocal({ ...local, initialStock: Number(e.target.value) })}
          onBlur={commitChanges}
          disabled={disabled || isImported || isSkipped}
          className="w-16 px-2 py-1 rounded-brand border border-border bg-surface text-right tabular-nums"
        />
      </td>
      <td className="p-2">
        <StatusPill status={row.status} />
      </td>
      <td className="p-2 text-right">
        {!isImported && !isSkipped && (
          <button
            type="button"
            onClick={() => onPatch(row.id, { skipped: true })}
            disabled={disabled}
            className="text-xs text-surface-fg/60 hover:text-red-700"
          >
            Skip
          </button>
        )}
      </td>
    </tr>
  );
}

function StatusPill({ status }: { status: ImportStagingRowDto['status'] }) {
  const cls = {
    raw: 'bg-surface-muted text-surface-fg/70',
    mapped: 'bg-blue-100 text-blue-700',
    edited: 'bg-blue-100 text-blue-700',
    ready: 'bg-emerald-100 text-emerald-700',
    skipped: 'bg-surface-muted text-surface-fg/50',
    imported: 'bg-emerald-200 text-emerald-900',
    error: 'bg-red-100 text-red-700',
  }[status];
  return <span className={`text-xs px-2 py-0.5 rounded-full ${cls}`}>{status}</span>;
}
