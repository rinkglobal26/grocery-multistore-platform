import { AdminShell } from '@/components/admin-shell';
import { ProductForm } from '@/components/product-form';
import { adminApi } from '@/lib/api';
import type {
  AdminProductDto,
  CategoryDto,
  CreateProductInput,
  MediaPresignDto,
} from '@groceryos/types';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';

async function presignAction(filename: string, contentType: string) {
  'use server';
  return adminApi<MediaPresignDto>('/media/presign', {
    init: { method: 'POST', body: JSON.stringify({ filename, contentType, kind: 'products' }) },
  });
}

async function createAction(input: CreateProductInput) {
  'use server';
  const p = await adminApi<AdminProductDto>('/catalog/admin/products', {
    init: { method: 'POST', body: JSON.stringify(input) },
  });
  revalidatePath('/catalog');
  revalidatePath('/inventory');
  revalidatePath('/dashboard');
  return { id: p.id };
}

export default async function NewProductPage() {
  const categories = await adminApi<CategoryDto[]>('/catalog/categories').catch(
    () => [] as CategoryDto[],
  );

  return (
    <AdminShell>
      <header className="mb-6">
        <Link href="/catalog" className="text-sm text-surface-fg/60 hover:underline">
          ← Catalog
        </Link>
        <h1 className="font-display text-2xl mt-1">New product</h1>
        <p className="text-sm text-surface-fg/60">
          Adds the product, a default variant, and an inventory row.
        </p>
      </header>

      <ProductForm
        mode="create"
        categories={categories}
        presignAction={presignAction}
        createAction={createAction}
      />
    </AdminShell>
  );
}
