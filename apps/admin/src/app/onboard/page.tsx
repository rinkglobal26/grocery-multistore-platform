'use client';

/**
 * Public catalog-intake page. Anyone with this URL can submit — no auth.
 *
 * Flow:
 *   1. Owner fills the form, drops files.
 *   2. We POST /api/imports with metadata + the file list.
 *   3. The API responds with one presigned PUT URL per file.
 *   4. The browser uploads each file directly to S3/MinIO.
 *   5. We show a "We got it" confirmation page.
 *
 * The platform team takes it from there inside /platform/imports.
 */

import { useState, type FormEvent } from 'react';
import Link from 'next/link';

interface FileSlot {
  file: File;
  uploaded?: boolean;
  error?: string;
}

const API_URL =
  typeof window !== 'undefined' && process.env.NEXT_PUBLIC_API_URL
    ? process.env.NEXT_PUBLIC_API_URL
    : '/api'; // proxied through the storefront in dev; on admin we hit API directly

export default function OnboardPage() {
  const [files, setFiles] = useState<FileSlot[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ submissionId: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  function addFiles(list: FileList | null) {
    if (!list) return;
    setFiles((prev) => {
      const next = [...prev];
      for (let i = 0; i < list.length && next.length < 10; i++) {
        const f = list.item(i)!;
        if (next.find((x) => x.file.name === f.name && x.file.size === f.size)) continue;
        next.push({ file: f });
      }
      return next;
    });
  }

  function removeFile(name: string) {
    setFiles((prev) => prev.filter((x) => x.file.name !== name));
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (files.length === 0) {
      setError('Add at least one file (Excel, CSV, or PDF).');
      return;
    }
    setBusy(true);
    setError(null);
    const f = new FormData(e.currentTarget);
    const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
    try {
      const res = await fetch(`${apiBase}/v1/imports`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          storeName: f.get('storeName'),
          contactName: f.get('contactName'),
          contactEmail: f.get('contactEmail'),
          contactPhone: f.get('contactPhone') || undefined,
          notes: f.get('notes') || undefined,
          files: files.map((x) => ({
            filename: x.file.name,
            contentType: x.file.type || 'application/octet-stream',
            sizeBytes: x.file.size,
          })),
        }),
      });
      if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
      const json = await res.json() as { submission: { id: string }; uploads: Array<{ filename: string; uploadUrl: string }> };

      // Upload each file in parallel.
      const uploadByName = new Map(json.uploads.map((u) => [u.filename, u.uploadUrl]));
      await Promise.all(
        files.map(async (slot) => {
          const url = uploadByName.get(slot.file.name);
          if (!url) {
            slot.error = 'No upload URL returned';
            return;
          }
          const put = await fetch(url, {
            method: 'PUT',
            headers: { 'content-type': slot.file.type || 'application/octet-stream' },
            body: slot.file,
          });
          if (!put.ok) slot.error = `Upload failed: ${put.status}`;
          else slot.uploaded = true;
        }),
      );

      setDone({ submissionId: json.submission.id });
    } catch (e: any) {
      setError(e.message ?? String(e));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4 py-12 bg-surface">
        <div className="max-w-xl w-full bg-surface border border-border rounded-brand p-8 text-center space-y-4">
          <div className="text-5xl">🎉</div>
          <h1 className="font-display text-3xl">Got it. Thanks!</h1>
          <p className="text-surface-fg/70">
            We received your files and one of our team will get back to you within one business day
            with your branded storefront and a login. Submission reference:
          </p>
          <code className="block font-mono text-xs bg-surface-muted px-3 py-2 rounded-brand">
            {done.submissionId}
          </code>
          <p className="text-sm text-surface-fg/60">
            Questions? Reply to the confirmation email you&apos;ll receive shortly.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-surface-muted py-12 px-4">
      <div className="max-w-2xl mx-auto">
        <header className="text-center mb-8 space-y-2">
          <h1 className="font-display text-4xl">Let&apos;s get your store online</h1>
          <p className="text-surface-fg/70 max-w-lg mx-auto">
            Send us whatever you have — a spreadsheet, a printed price list, a photo of your
            shelves, your invoice from your distributor. We&apos;ll clean it up, organize it, and
            have your online storefront ready in 1–2 business days.
          </p>
        </header>

        <form onSubmit={submit} className="bg-surface border border-border rounded-brand p-6 space-y-5">
          <section className="grid sm:grid-cols-2 gap-4">
            <Field label="Store name" name="storeName" required defaultValue="" />
            <Field label="Your name" name="contactName" required defaultValue="" />
            <Field label="Email" name="contactEmail" type="email" required defaultValue="" />
            <Field label="Phone (optional)" name="contactPhone" type="tel" />
          </section>

          <label className="block text-sm">
            <span>Anything we should know? (categories you sell, brand preferences, etc.)</span>
            <textarea
              name="notes"
              rows={3}
              maxLength={2000}
              className="mt-1 w-full px-3 py-2 rounded-brand border border-border bg-surface"
              placeholder="e.g. We do mostly produce + bakery, weekly specials change on Mondays."
            />
          </label>

          <section className="space-y-2">
            <div className="text-sm font-medium">Your product list</div>
            <FileDropZone onFiles={addFiles} disabled={busy} />
            {files.length > 0 && (
              <ul className="space-y-1 text-sm">
                {files.map((slot) => (
                  <li
                    key={slot.file.name}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-brand bg-surface-muted border border-border"
                  >
                    <span className="truncate">
                      {slot.file.name}{' '}
                      <span className="text-xs text-surface-fg/60">
                        ({(slot.file.size / 1024).toFixed(0)} KB)
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFile(slot.file.name)}
                      className="text-xs text-surface-fg/60 hover:text-red-700"
                      disabled={busy}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-surface-fg/60">
              Accepted: Excel (.xlsx, .xls), CSV, PDF, or photos of paper lists. Up to 10 files,
              25&nbsp;MB each.
            </p>
          </section>

          {error && (
            <div className="rounded-brand border border-red-200 bg-red-50 text-red-700 p-3 text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full px-4 py-3 rounded-brand bg-primary text-primary-fg font-medium disabled:opacity-60"
          >
            {busy ? 'Uploading…' : 'Send it over'}
          </button>
          <p className="text-xs text-surface-fg/60 text-center">
            By submitting, you agree we can contact you about your store setup. No spam.
          </p>
        </form>

        <p className="text-center text-sm text-surface-fg/60 mt-6">
          Already have a store with us?{' '}
          <Link href="/login" className="text-primary underline">
            Sign in to your dashboard
          </Link>
          .
        </p>
      </div>
    </main>
  );
}

function Field({
  label,
  name,
  required,
  type = 'text',
  defaultValue,
}: {
  label: string;
  name: string;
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

function FileDropZone({
  onFiles,
  disabled,
}: {
  onFiles: (f: FileList | null) => void;
  disabled?: boolean;
}) {
  return (
    <label
      onDrop={(e) => {
        e.preventDefault();
        if (!disabled) onFiles(e.dataTransfer.files);
      }}
      onDragOver={(e) => e.preventDefault()}
      className={
        'block rounded-brand border-2 border-dashed p-6 text-center cursor-pointer transition-colors ' +
        (disabled ? 'border-border opacity-60' : 'border-border hover:border-primary/60 hover:bg-surface-muted')
      }
    >
      <input
        type="file"
        multiple
        className="sr-only"
        accept=".xlsx,.xls,.csv,.tsv,.pdf,image/*"
        onChange={(e) => onFiles(e.target.files)}
        disabled={disabled}
      />
      <div className="text-2xl mb-1">📎</div>
      <div className="font-medium">Drop files here or click to choose</div>
      <div className="text-xs text-surface-fg/60 mt-1">
        Excel, CSV, PDF, or images
      </div>
    </label>
  );
}
