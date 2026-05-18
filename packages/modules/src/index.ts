/**
 * Module registry — the source of truth for every optional GroceryOS module.
 *
 * Adding a new module:
 *  1. Add it to MODULE_REGISTRY below.
 *  2. Implement backend feature in apps/api/src/modules/<key>/ and gate it
 *     with @RequiresModule('<key>').
 *  3. Add frontend gates with `isModuleEnabled(store, '<key>')`.
 *  4. (If paid) wire monthlyPriceCents into the billing service.
 */

export type ModuleKey =
  | 'inventory-pos-sync'
  | 'delivery-pickup'
  | 'loyalty'
  | 'subscriptions'
  | 'ebt-snap'
  | 'b2b-wholesale'
  | 'marketplace';

export interface ModuleDefinition {
  key: ModuleKey;
  name: string;
  summary: string;
  category: 'operations' | 'sales' | 'compliance';
  monthlyPriceCents: number;     // 0 = free, included with platform
  status: 'ga' | 'beta' | 'planned';
  requires?: ModuleKey[];        // hard dependencies on other modules
}

export const MODULE_REGISTRY: Record<ModuleKey, ModuleDefinition> = {
  'inventory-pos-sync': {
    key: 'inventory-pos-sync',
    name: 'Inventory & POS Sync',
    summary: 'Keep online stock and prices in sync with your in-store POS (Square, Clover).',
    category: 'operations',
    monthlyPriceCents: 4900,
    status: 'ga',
  },
  'delivery-pickup': {
    key: 'delivery-pickup',
    name: 'Delivery & Local Pickup',
    summary: 'Delivery zones, time slots, in-house drivers, and on-demand dispatch via DoorDash Drive or Uber Direct.',
    category: 'operations',
    monthlyPriceCents: 3900,
    status: 'ga',
  },
  loyalty: {
    key: 'loyalty',
    name: 'Loyalty & Coupons',
    summary: 'Points, tiers, promo codes, and store-specific marketing campaigns.',
    category: 'sales',
    monthlyPriceCents: 2900,
    status: 'beta',
  },
  subscriptions: {
    key: 'subscriptions',
    name: 'Subscriptions',
    summary: 'Recurring orders for weekly produce baskets, milk, and pantry staples.',
    category: 'sales',
    monthlyPriceCents: 2900,
    status: 'beta',
  },
  'ebt-snap': {
    key: 'ebt-snap',
    name: 'EBT / SNAP Payments',
    summary: 'Accept EBT for SNAP-eligible online orders (US-only, requires USDA authorization).',
    category: 'compliance',
    monthlyPriceCents: 9900,
    status: 'planned',
  },
  'b2b-wholesale': {
    key: 'b2b-wholesale',
    name: 'B2B / Wholesale',
    summary: 'Negotiated pricing, NET terms, and bulk catalog for restaurant & shop customers.',
    category: 'sales',
    monthlyPriceCents: 7900,
    status: 'planned',
  },
  marketplace: {
    key: 'marketplace',
    name: 'Marketplace',
    summary: 'Let local farms and bakeries list on your storefront with revenue share.',
    category: 'sales',
    monthlyPriceCents: 4900,
    status: 'planned',
  },
};

export function isModuleEnabled(
  enabledModules: ReadonlyArray<string>,
  key: ModuleKey,
): boolean {
  return enabledModules.includes(key);
}

export function listModules(): ModuleDefinition[] {
  return Object.values(MODULE_REGISTRY);
}
