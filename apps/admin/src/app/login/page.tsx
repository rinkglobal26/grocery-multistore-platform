import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

async function login(formData: FormData) {
  'use server';
  const email = String(formData.get('email') ?? '');
  const password = String(formData.get('password') ?? '');

  const res = await fetch(`${API_URL}/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    return; // TODO surface an error
  }
  const body = await res.json();
  const c = cookies();
  c.set('goss_at', body.accessToken, { httpOnly: true, sameSite: 'lax', path: '/' });
  if (body.memberships?.[0]) {
    c.set('goss_store', body.memberships[0].storeSlug, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    });
  }
  redirect('/dashboard');
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <form
        action={login}
        className="w-full max-w-sm space-y-4 bg-surface p-6 rounded-brand border border-border"
      >
        <h1 className="font-display text-2xl">GroceryOS Admin</h1>
        <p className="text-sm text-surface-fg/60">Sign in to manage your store.</p>
        <label className="block text-sm">
          <span>Email</span>
          <input
            name="email"
            type="email"
            required
            defaultValue="owner@greenmart.test"
            className="mt-1 w-full px-3 py-2 rounded-brand border border-border"
          />
        </label>
        <label className="block text-sm">
          <span>Password</span>
          <input
            name="password"
            type="password"
            required
            defaultValue="password123"
            className="mt-1 w-full px-3 py-2 rounded-brand border border-border"
          />
        </label>
        <button
          type="submit"
          className="w-full px-4 py-2 rounded-brand bg-primary text-primary-fg"
        >
          Sign in
        </button>
      </form>
    </div>
  );
}
