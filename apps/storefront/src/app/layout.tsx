import type { Metadata } from 'next';
import { headers } from 'next/headers';
import './globals.css';
import { sf } from '@/lib/api';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';
import { CartProvider } from '@/components/cart-provider';

export const metadata: Metadata = {
  title: 'GroceryOS Storefront',
  description: 'Real food, real fast — from your neighborhood market.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const h = headers();
  const slug = h.get('x-store-slug');

  if (!slug) {
    return (
      <html lang="en">
        <body className="min-h-screen flex items-center justify-center p-6">
          <div className="max-w-md text-center space-y-4">
            <h1 className="text-2xl font-display">GroceryOS</h1>
            <p>
              No store selected. In local dev, open{' '}
              <a className="underline" href="http://greenmart.localhost:3000">
                greenmart.localhost:3000
              </a>
              .
            </p>
          </div>
        </body>
      </html>
    );
  }

  const home = await sf.home();
  const b = home.store.branding;
  const styleVars: Record<string, string> = {
    '--color-primary': b.colors.primary,
    '--color-primary-fg': b.colors.primaryFg,
    '--color-accent': b.colors.accent,
    '--color-accent-fg': b.colors.accentFg,
    '--color-surface': b.colors.surface,
    '--color-surface-fg': b.colors.surfaceFg,
    '--color-surface-muted': b.colors.surfaceMuted,
    '--color-border': b.colors.border,
    '--font-display': b.fonts.display,
    '--font-sans': b.fonts.sans,
    '--radius-brand': b.radius,
  };

  return (
    <html lang="en" style={styleVars as React.CSSProperties}>
      <body className="min-h-screen flex flex-col font-sans">
        <CartProvider>
          <SiteHeader store={home.store} />
          <main className="flex-1">{children}</main>
          <SiteFooter store={home.store} />
        </CartProvider>
      </body>
    </html>
  );
}
