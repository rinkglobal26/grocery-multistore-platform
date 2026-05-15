import { NextResponse, type NextRequest } from 'next/server';

/**
 * Resolve the tenant store from the incoming host header.
 * Sets `x-store-slug` so server components / fetch calls can rely on it.
 *
 * Dev:   greenmart.localhost:3000 → "greenmart"
 * Prod:  greenmart.groceryos.app → "greenmart"
 * Custom: shop.greenmart.com → looked up via /v1/stores/by-domain (TODO)
 */
export function middleware(req: NextRequest) {
  const host = req.headers.get('host') ?? '';
  const hostname = host.split(':')[0] ?? '';
  const parts = hostname.split('.');
  const slug = parts.length >= 2 ? parts[0] : null;

  const res = NextResponse.next();
  if (slug && slug !== 'www') {
    res.headers.set('x-store-slug', slug);
  }
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|demo/.*).*)'],
};
