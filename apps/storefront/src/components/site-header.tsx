import type { StoreDto } from '@groceryos/types';
import Link from 'next/link';
import { CartCountBadge } from './cart-count-badge';

export function SiteHeader({ store }: { store: StoreDto }) {
  return (
    <header className="border-b border-border bg-surface">
      <div className="max-w-6xl mx-auto px-4 py-4 flex items-center gap-6">
        <Link href="/" className="font-display text-xl font-semibold">
          {store.name}
        </Link>
        <nav className="hidden md:flex items-center gap-5 text-sm">
          <Link href="/c/produce" className="hover:text-primary">Produce</Link>
          <Link href="/c/bakery" className="hover:text-primary">Bakery</Link>
          <Link href="/c/meat-seafood" className="hover:text-primary">Meat & Seafood</Link>
          <Link href="/c/dairy-eggs" className="hover:text-primary">Dairy & Eggs</Link>
          <Link href="/c/pantry" className="hover:text-primary">Pantry</Link>
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <Link href="/search" className="hover:text-primary">Search</Link>
          <CartCountBadge />
        </div>
      </div>
    </header>
  );
}
