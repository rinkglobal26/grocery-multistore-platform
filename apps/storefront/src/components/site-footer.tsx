import type { StoreDto } from '@groceryos/types';

export function SiteFooter({ store }: { store: StoreDto }) {
  return (
    <footer className="border-t border-border bg-surface-muted">
      <div className="max-w-6xl mx-auto px-4 py-8 text-sm text-surface-fg/70 grid md:grid-cols-3 gap-6">
        <div>
          <div className="font-display text-base text-surface-fg">{store.name}</div>
          <p className="mt-1">Local groceries. Picked with care. Delivered or ready when you are.</p>
        </div>
        <div>
          <div className="font-medium text-surface-fg mb-1">Shop</div>
          <ul className="space-y-1">
            <li><a href="/c/produce">Produce</a></li>
            <li><a href="/c/bakery">Bakery</a></li>
            <li><a href="/c/pantry">Pantry</a></li>
          </ul>
        </div>
        <div>
          <div className="font-medium text-surface-fg mb-1">About</div>
          <ul className="space-y-1">
            <li><a href="#">Our story</a></li>
            <li><a href="#">Stores</a></li>
            <li><a href="#">Contact</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border py-3 text-center text-xs text-surface-fg/60">
        Powered by GroceryOS
      </div>
    </footer>
  );
}
