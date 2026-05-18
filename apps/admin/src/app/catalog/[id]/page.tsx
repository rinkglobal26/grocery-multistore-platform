import Link from 'next/link';
import { AdminShell } from '@/components/admin-shell';
import { ProductForm } from '@/components/product-form';
import { adminApi } from '@/lib/api';
import type {
  AdminProductDto,
  CategoryDto,
  MediaPresignDto,
  UpdateProductInput,
} from '@groceryos/types';
import { revalidatePath } from 'next/cache';
import { ArchiveButton } from './archive-button';

async function presignAction(filename: string, contentType: string) {
  'use server';
  return adminApi<MediaPresignDto>('/media/presign', {
    init: { method: 'POST', body: JSON.stringify({ filename, contentType, kind: 'products' }) },
  });
}

async function updateAction(id: string, input: UpdateProductInput) {
  'use server';
  const p = await adminApi<AdminProductDto>(`/catalog/admin/products/${id}`, {
    init: { method: 'PATCH', body: JSON.stringify(input) },
  });
  revalidatePath('/catalog');
  revalidatePath(`/catalog/${id}`);
  revalidatePath('/inventory');
  return { id: p.id };
}

async function archiveAction(id: string) {
  'use server';
  await adminApi<AdminProductDto>(`/catalog/admin/products/${id}`, {
    init: { method: 'DELETE' },
  });
  revalidatePath('/catalog');
}

export default async function EditProductPage({ params }: { params: { id: string } }) {
  const [product, categories] = await Promise.all([
    adminApi<AdminProductDto>(`/catalog/admin/products/${params.id}`).catch(() => null),
    adminApi<CategoryDto[]>('/catalog/categories').catch(() => [] as CategoryDto[]),
  ]);

  if (!product) {
    return (
      <AdminShell>
        <p className="text-surface-fg/60">Product not found.</p>
      </AdminShell>
    );
  }

  return (
    <AdminShell>
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <Link href="/catalog" className="text-sm text-surface-fg/60 hover:underline">
            ← Catalog
          </Link>
          <h1 className="font-display text-2xl mt-1">{product.name}</h1>
          <div className="text-sm text-surface-fg/60">
            {product.status}
            {' · '}
            <code className="font-mono text-xs">{product.sku}</code>
          </div>
        </div>
        {product.status !== 'archived' && (
          <ArchiveButton productId={product.id} archiveAction={archiveAction} />
        )}
      </header>

      <ProductForm
        mode="edit"
        initial={product}
        categories={categories}
        presignAction={presignAction}
        updateAction={updateAction}
      />
    </AdminShell>
  );
}
