import { cookies } from 'next/headers';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

interface ApiOpts {
  init?: RequestInit;
  storeSlug?: string;
}

function buildHeaders(opts: ApiOpts = {}): Record<string, string> {
  const c = cookies();
  const token = c.get('goss_at')?.value;
  const slug = opts.storeSlug ?? c.get('goss_store')?.value;
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  if (slug) headers['x-store-slug'] = slug;
  if (opts.init?.headers) Object.assign(headers, opts.init.headers);
  return headers;
}

export async function adminApi<T>(path: string, opts: ApiOpts = {}): Promise<T> {
  const res = await fetch(`${API_URL}/v1${path}`, {
    ...opts.init,
    headers: buildHeaders(opts),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`API ${path} → ${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

/** Server actions need an absolute API URL; they don't go through cookies(). */
export function getApiUrl(): string {
  return API_URL;
}
