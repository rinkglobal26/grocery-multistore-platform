import { headers } from 'next/headers';
import type {
  StorefrontHomeDto,
  ProductCardDto,
  ProductDetailDto,
  CategoryDto,
} from '@groceryos/types';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

function tenantSlug(): string {
  const h = headers();
  const slug = h.get('x-store-slug');
  if (!slug) throw new Error('No tenant resolved (missing x-store-slug header)');
  return slug;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}/v1${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      'x-store-slug': tenantSlug(),
      ...(init?.headers ?? {}),
    },
    // Re-fetch on every request in dev; tune per-page in production.
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`API ${path} failed: ${res.status} ${await res.text()}`);
  }
  return res.json() as Promise<T>;
}

export const sf = {
  home: () => api<StorefrontHomeDto>('/storefront/home'),
  categories: () => api<CategoryDto[]>('/catalog/categories'),
  products: (q: { category?: string; q?: string; limit?: number } = {}) => {
    const sp = new URLSearchParams();
    if (q.category) sp.set('category', q.category);
    if (q.q) sp.set('q', q.q);
    if (q.limit) sp.set('limit', String(q.limit));
    return api<ProductCardDto[]>(`/catalog/products?${sp.toString()}`);
  },
  product: (slug: string) => api<ProductDetailDto>(`/catalog/products/${slug}`),
};
