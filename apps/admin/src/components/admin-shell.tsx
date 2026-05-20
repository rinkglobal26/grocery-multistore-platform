import Link from 'next/link';
import type { ReactNode } from 'react';

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-[220px_1fr] min-h-screen">
      <aside className="border-r border-border bg-surface-muted p-4 space-y-1 text-sm">
        <div className="font-display text-lg mb-4 px-2">GroceryOS</div>
        <NavLink href="/dashboard">Dashboard</NavLink>
        <NavLink href="/orders">Orders</NavLink>
        <NavLink href="/catalog">Catalog</NavLink>
        <NavLink href="/inventory">Inventory</NavLink>
        <NavLink href="/customers">Customers</NavLink>
        <NavLink href="/storefront">Storefront</NavLink>
        <NavLink href="/marketing">Marketing</NavLink>
        <div className="mt-6 mb-1 px-2 text-xs uppercase tracking-wider text-surface-fg/50">
          Modules
        </div>
        <NavLink href="/modules/inventory-pos-sync">Inventory & POS</NavLink>
        <NavLink href="/modules/delivery-pickup">Delivery & Pickup</NavLink>
        <div className="mt-6 mb-1 px-2 text-xs uppercase tracking-wider text-surface-fg/50">
          Setup
        </div>
        <NavLink href="/settings">Settings</NavLink>
        <div className="mt-6 mb-1 px-2 text-xs uppercase tracking-wider text-surface-fg/50">
          Platform
        </div>
        <NavLink href="/platform/imports">Catalog imports</NavLink>
      </aside>
      <main className="p-6">{children}</main>
    </div>
  );
}

function NavLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="block px-2 py-1.5 rounded-brand hover:bg-border text-surface-fg"
    >
      {children}
    </Link>
  );
}
