'use client';

import { useCallback, useRef, useState } from 'react';
import type { MediaPresignDto } from '@groceryos/types';

interface Props {
  value: string[];
  onChange: (urls: string[]) => void;
  /** Server action that issues a presigned PUT URL (delegated to admin/api proxy). */
  presignAction: (filename: string, contentType: string) => Promise<MediaPresignDto>;
  max?: number;
}

/**
 * Direct-to-S3 image uploader.
 *
 * Flow:
 *   1. User picks a file.
 *   2. We call presignAction → API issues a short-lived PUT URL.
 *   3. The browser PUTs the file body straight to S3/MinIO.
 *   4. We append the resulting public URL to `value` via onChange.
 *
 * Why direct-to-S3 instead of streaming through the API: keeps the API
 * stateless and cheap, avoids 30 MB body-parser config drama, and is
 * exactly how this works in prod against R2.
 */
export function ImageUploader({ value, onChange, presignAction, max = 6 }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      setError(null);
      setBusy(true);
      try {
        const remaining = Math.max(0, max - value.length);
        const toUpload = Array.from(files).slice(0, remaining);
        const uploaded: string[] = [];
        for (const file of toUpload) {
          if (!file.type.startsWith('image/')) {
            throw new Error(`Not an image: ${file.name}`);
          }
          if (file.size > 8 * 1024 * 1024) {
            throw new Error(`${file.name} is larger than 8 MB`);
          }
          const presigned = await presignAction(file.name, file.type);
          const put = await fetch(presigned.uploadUrl, {
            method: 'PUT',
            headers: { 'content-type': file.type },
            body: file,
          });
          if (!put.ok) throw new Error(`Upload failed: ${put.status} ${await put.text()}`);
          uploaded.push(presigned.publicUrl);
        }
        onChange([...value, ...uploaded]);
      } catch (e: any) {
        setError(e.message ?? String(e));
      } finally {
        setBusy(false);
        if (inputRef.current) inputRef.current.value = '';
      }
    },
    [value, max, onChange, presignAction],
  );

  function removeAt(i: number) {
    onChange(value.filter((_, idx) => idx !== i));
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
        {value.map((url, i) => (
          <div
            key={url}
            className="relative aspect-square rounded-brand overflow-hidden border border-border bg-surface-muted group"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" className="w-full h-full object-cover" />
            <button
              type="button"
              onClick={() => removeAt(i)}
              className="absolute top-1 right-1 px-1.5 py-0.5 text-xs rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 transition-opacity"
              aria-label="Remove"
            >
              ×
            </button>
            {i === 0 && (
              <span className="absolute bottom-1 left-1 px-1.5 py-0.5 text-[10px] rounded-full bg-primary text-primary-fg">
                Primary
              </span>
            )}
          </div>
        ))}
        {value.length < max && (
          <label
            className={
              'aspect-square rounded-brand border-2 border-dashed flex flex-col items-center justify-center text-xs gap-1 cursor-pointer transition-colors ' +
              (busy ? 'border-primary/40 bg-primary/5' : 'border-border hover:border-primary/60 hover:bg-surface-muted')
            }
          >
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              disabled={busy}
              onChange={(e) => handleFiles(e.target.files)}
            />
            <span className="text-2xl text-surface-fg/40 leading-none">{busy ? '…' : '+'}</span>
            <span className="text-surface-fg/60">{busy ? 'Uploading' : 'Add image'}</span>
          </label>
        )}
      </div>
      {error && (
        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-brand p-2">
          {error}
        </p>
      )}
      <p className="text-xs text-surface-fg/60">
        Drag-drop or click. First image is the primary thumbnail. JPG / PNG / WebP, up to 8&nbsp;MB
        each.
      </p>
    </div>
  );
}
