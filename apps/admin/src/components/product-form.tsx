'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ImageUploader } from './image-uploader';
import type {
  AdminProductDto,
  CategoryDto,
  CreateProductInput,
  MediaPresignDto,
  UpdateProductInput,
  UnitOfMeasureDto,
} from '@groceryos/types';

type Mode = 'create' | 'edit';

interface Props {
  mode: Mode;
  initial?: AdminProductDto;
  categories: CategoryDto[];
  presignAction: (filename: string, contentType: string) => Promise<MediaPresignDto>;
  createAction?: (input: CreateProductInput) => Promise<{ id: string }>;
  updateAction?: (id: string, input: UpdateProductInput) => Promise<{ id: string }>;
}

const UNITS: UnitOfMeasureDto[] = ['each', 'lb', 'oz', 'kg', 'g', 'pack'];

export function ProductForm({
  mode,
  initial,
  categories,
  presignAction,
  createAction,
  updateAction,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [imageUrls, setImageUrls] = useState<string[]>(initial?.imageUrls ?? []);
  const [tagsText, setTagsText] = useState((initial?.tags ?? []).join(', '));
  const [allergensText, setAllergensText] = useState((initial?.allergens ?? []).join(', '));

  function dollarsToCents(v: string): number {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.round(n * 100);
  }

  function centsToDollars(c: number | null | undefined): string {
    if (c == null) return '';
    return (c / 100).toFixed(2);
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);

    const name = String(f.get('name') ?? '').trim();
    const sku = String(f.get('sku') ?? '').trim();
    if (!name || !sku) {
      setError('Name and SKU are required');
      return;
    }

    const compareRaw = String(f.get('compareAtPrice') ?? '').trim();
    const compareCents = compareRaw ? dollarsToCents(compareRaw) : null;

    const base = {
      name,
      slug: String(f.get('slug') ?? '').trim() || undefined,
      sku,
      description: String(f.get('description') ?? '').trim() || undefined,
      brand: String(f.get('brand') ?? '').trim() || undefined,
      categoryId: (String(f.get('categoryId') ?? '') || null) as string | null,
      unitOfMeasure: String(f.get('unitOfMeasure') ?? 'each') as UnitOfMeasureDto,
      imageUrls,
      tags: tagsText.split(',').map((s) => s.trim()).filter(Boolean),
      allergens: allergensText.split(',').map((s) => s.trim()).filter(Boolean),
      priceCents: dollarsToCents(String(f.get('price') ?? '0')),
      compareAtPriceCents: compareCents,
      lowStockThreshold: Number(f.get('lowStockThreshold') ?? 5),
    };

    startTransition(async () => {
      try {
        if (mode === 'create' && createAction) {
          const initialStock = Number(f.get('initialStock') ?? 0);
          const res = await createAction({ ...base, initialStock });
          router.push(`/catalog/${res.id}`);
        } else if (mode === 'edit' && updateAction && initial) {
          await updateAction(initial.id, base);
          router.refresh();
        }
      } catch (e: any) {
        setError(e.message ?? String(e));
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-6 max-w-3xl">
      {error && (
        <div className="rounded-brand border border-red-200 bg-red-50 text-red-700 p-3 text-sm">
          {error}
        </div>
      )}

      <section className="space-y-3">
        <h2 className="font-medium">Images</h2>
        <ImageUploader value={imageUrls} onChange={setImageUrls} presignAction={presignAction} />
      </section>

      <section className="grid sm:grid-cols-2 gap-3">
        <Field label="Name" name="name" required defaultValue={initial?.name} />
        <Field label="Brand" name="brand" defaultValue={initial?.brand ?? ''} />
        <Field
          label="Slug"
          name="slug"
          defaultValue={initial?.slug}
          hint={mode === 'create' ? 'Auto-generated from name if blank' : undefined}
        />
        <Field label="SKU" name="sku" required defaultValue={initial?.sku} />
      </section>

      <section>
        <label className="block text-sm">
          <span>Description</span>
          <textarea
            name="description"
            rows={3}
            defaultValue={initial?.description ?? ''}
            className="mt-1 w-full px-3 py-2 rounded-brand border border-border bg-surface"
          />
        </label>
      </section>

      <section className="grid sm:grid-cols-3 gap-3">
        <label className="block text-sm">
          <span>Category</span>
          <select
            name="categoryId"
            defaultValue={initial?.categoryId ?? ''}
            className="mt-1 w-full px-3 py-2 rounded-brand border border-border bg-surface"
          >
            <option value="">— Uncategorised —</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span>Unit of measure</span>
          <select
            name="unitOfMeasure"
            defaultValue={initial?.unitOfMeasure ?? 'each'}
            className="mt-1 w-full px-3 py-2 rounded-brand border border-border bg-surface"
          >
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </label>
        <Field
          label="Low-stock threshold"
          name="lowStockThreshold"
          type="number"
          defaultValue={initial?.inventory?.lowStockThreshold?.toString() ?? '5'}
        />
      </section>

      <section className="grid sm:grid-cols-3 gap-3">
        <Field
          label="Price ($)"
          name="price"
          type="number"
          required
          step="0.01"
          defaultValue={centsToDollars(initial?.defaultVariant?.priceCents ?? 0)}
        />
        <Field
          label="Compare-at price ($)"
          name="compareAtPrice"
          type="number"
          step="0.01"
          defaultValue={centsToDollars(initial?.defaultVariant?.compareAtPriceCents ?? null)}
          hint="Optional. Strike-through original price for sale display."
        />
        {mode === 'create' && (
          <Field
            label="Initial stock"
            name="initialStock"
            type="number"
            defaultValue="0"
            hint="Sets the on-hand inventory at creation."
          />
        )}
      </section>

      <section className="grid sm:grid-cols-2 gap-3">
        <label className="block text-sm">
          <span>Tags</span>
          <input
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="organic, local, gluten-free"
            className="mt-1 w-full px-3 py-2 rounded-brand border border-border bg-surface"
          />
          <span className="text-xs text-surface-fg/60">Comma-separated</span>
        </label>
        <label className="block text-sm">
          <span>Allergens</span>
          <input
            value={allergensText}
            onChange={(e) => setAllergensText(e.target.value)}
            placeholder="milk, soy, peanuts"
            className="mt-1 w-full px-3 py-2 rounded-brand border border-border bg-surface"
          />
          <span className="text-xs text-surface-fg/60">Comma-separated</span>
        </label>
      </section>

      <div className="flex items-center gap-2 pt-2">
        <button
          type="submit"
          disabled={pending}
          className="px-4 py-2 rounded-brand bg-primary text-primary-fg disabled:opacity-60"
        >
          {pending
            ? mode === 'create'
              ? 'Creating…'
              : 'Saving…'
            : mode === 'create'
              ? 'Create product'
              : 'Save changes'}
        </button>
        <button
          type="button"
          onClick={() => router.push('/catalog')}
          className="px-4 py-2 rounded-brand border border-border"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function Field({
  label,
  name,
  type = 'text',
  required,
  step,
  defaultValue,
  hint,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  step?: string;
  defaultValue?: string;
  hint?: string;
}) {
  return (
    <label className="block text-sm">
      <span>{label}</span>
      <input
        name={name}
        type={type}
        required={required}
        step={step}
        defaultValue={defaultValue}
        className="mt-1 w-full px-3 py-2 rounded-brand border border-border bg-surface"
      />
      {hint && <span className="text-xs text-surface-fg/60">{hint}</span>}
    </label>
  );
}
