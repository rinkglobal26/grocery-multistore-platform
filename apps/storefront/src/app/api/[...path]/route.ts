/**
 * Same-origin proxy from /api/* → the upstream API server.
 * This solves two problems:
 *   1. The browser's host header is the storefront's tenant subdomain
 *      (greenmart.localhost:3000). Forwarding it to the API as
 *      x-store-slug means the API picks the right tenant.
 *   2. No CORS preflight headaches from the browser.
 */
import { NextRequest } from 'next/server';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

async function proxy(req: NextRequest, { params }: { params: { path: string[] } }) {
  const tail = params.path.join('/');
  const url = new URL(req.url);
  const target = `${API_URL}/v1/${tail}${url.search}`;

  const host = req.headers.get('host') ?? '';
  const hostname = host.split(':')[0] ?? '';
  const slug = hostname.split('.')[0];

  const headers: Record<string, string> = {};
  const ct = req.headers.get('content-type');
  if (ct) headers['content-type'] = ct;
  if (slug && slug !== 'www' && slug !== 'localhost') {
    headers['x-store-slug'] = slug;
  }

  const body =
    req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.text();

  const upstream = await fetch(target, {
    method: req.method,
    headers,
    body,
  });

  const respBody = await upstream.text();
  return new Response(respBody, {
    status: upstream.status,
    headers: { 'content-type': upstream.headers.get('content-type') ?? 'application/json' },
  });
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
export const PUT = proxy;
