/**
 * DTO types shared between the API and the Next.js apps.
 * These mirror what the API actually returns over the wire — they should
 * be the only thing the storefront/admin imports about the data shape.
 */

export interface StoreBrandingDto {
  colors: {
    primary: string;
    primaryFg: string;
    accent: string;
    accentFg: string;
    surface: string;
    surfaceFg: string;
    surfaceMuted: string;
    border: string;
  };
  fonts: { display: string; sans: string };
  radius: string;
  heroStyle: 'editorial' | 'promotional' | 'minimal';
  logoUrl?: string;
}

export interface StoreDto {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  currency: string;
  branding: StoreBrandingDto;
  enabledModules: string[];
}

export interface CategoryDto {
  id: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  parentId: string | null;
  position: number;
}

export interface MoneyDto {
  cents: number;
  currency: string;
}

export interface ProductCardDto {
  id: string;
  slug: string;
  name: string;
  brand: string | null;
  imageUrl: string | null;
  unitOfMeasure: string;
  price: MoneyDto;
  compareAtPrice: MoneyDto | null;
  inStock: boolean;
  tags: string[];
}

export interface ProductDetailDto extends ProductCardDto {
  description: string | null;
  imageUrls: string[];
  allergens: string[];
  variants: Array<{
    id: string;
    name: string;
    sku: string;
    price: MoneyDto;
    compareAtPrice: MoneyDto | null;
    inStock: boolean;
  }>;
}

export interface StorefrontBlockDto {
  id: string;
  kind: 'hero' | 'category_tiles' | 'featured_collection' | 'editorial' | 'banner';
  position: number;
  content: Record<string, unknown>;
}

export interface StorefrontHomeDto {
  store: StoreDto;
  blocks: StorefrontBlockDto[];
}

// --- Cart ------------------------------------------------------------------

export type SubstitutionPrefDto = 'allow_swap' | 'refund_only' | 'contact_me';

export interface CartLineDto {
  id: string;
  variantId: string;
  productSlug: string;
  productName: string;
  variantName: string;
  imageUrl: string | null;
  unitPrice: MoneyDto;
  quantity: number;
  lineTotal: MoneyDto;
  substitutionPref: SubstitutionPrefDto;
  inStock: boolean;
  maxAvailable: number;
}

export interface CartDto {
  id: string;
  sessionKey: string;
  items: CartLineDto[];
  subtotal: MoneyDto;
  itemCount: number;
}

// --- Checkout & orders -----------------------------------------------------

export type FulfillmentTypeDto = 'pickup' | 'delivery' | 'curbside';

export type OrderStatusDto =
  | 'pending_payment'
  | 'confirmed'
  | 'picking'
  | 'packed'
  | 'ready'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export interface DeliverySlotDto {
  id: string;
  type: FulfillmentTypeDto;
  startsAt: string; // ISO
  endsAt: string;
  available: boolean;
}

export interface PlacePickupOrderInput {
  sessionKey: string;
  slotId: string;
  customer: {
    email: string;
    firstName: string;
    lastName: string;
    phone?: string;
  };
  customerNote?: string;
}

export interface OrderLineDto {
  id: string;
  productName: string;
  variantName: string;
  quantity: number;
  unitPrice: MoneyDto;
  lineTotal: MoneyDto;
}

export interface OrderDto {
  id: string;
  number: string;
  status: OrderStatusDto;
  fulfillmentType: FulfillmentTypeDto;
  slot: { id: string; startsAt: string; endsAt: string } | null;
  customer: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    email: string;
    phone: string | null;
  };
  subtotal: MoneyDto;
  tax: MoneyDto;
  deliveryFee: MoneyDto;
  total: MoneyDto;
  items: OrderLineDto[];
  customerNote: string | null;
  internalNote: string | null;
  createdAt: string;
  placedAt: string | null;
  deliveredAt: string | null;
}

// --- Inventory -------------------------------------------------------------

export interface InventoryItemDto {
  variantId: string;
  productId: string;
  productName: string;
  variantName: string;
  sku: string;
  imageUrl: string | null;
  quantityOnHand: number;
  quantityReserved: number;
  lowStockThreshold: number;
  isLowStock: boolean;
  isOutOfStock: boolean;
}

export type InventoryAdjustmentReason =
  | 'received'
  | 'sold'
  | 'shrink'
  | 'transfer'
  | 'manual'
  | 'pos_sync';

export interface InventoryAdjustmentInput {
  variantId: string;
  delta: number;
  reason: InventoryAdjustmentReason;
}

// --- Dashboard -------------------------------------------------------------

export interface DashboardMetricsDto {
  todayRevenue: MoneyDto;
  todayOrders: number;
  openOrders: number;
  lowStockCount: number;
  recentOrders: Array<{
    id: string;
    number: string;
    status: OrderStatusDto;
    total: MoneyDto;
    customerName: string;
    createdAt: string;
  }>;
  topProducts: Array<{
    productSlug: string;
    productName: string;
    quantitySold: number;
    revenue: MoneyDto;
  }>;
  lowStockItems: Array<{
    variantId: string;
    productName: string;
    variantName: string;
    quantityOnHand: number;
    lowStockThreshold: number;
  }>;
}

// --- Auth ------------------------------------------------------------------

export interface AuthSessionDto {
  user: { id: string; email: string; name: string | null };
  accessToken: string;
  refreshToken: string;
  memberships: Array<{
    storeId: string;
    storeSlug: string;
    role: 'owner' | 'manager' | 'picker' | 'marketing';
  }>;
}
