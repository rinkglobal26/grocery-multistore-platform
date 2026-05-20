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
  /** Which payment methods this store will accept at checkout. */
  paymentMethods: {
    payAtPickup: boolean;
    card: boolean;
  };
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

export type PaymentMethodDto = 'pay_at_pickup' | 'card';

export interface PlacePickupOrderInput {
  sessionKey: string;
  slotId: string;
  paymentMethod: PaymentMethodDto;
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
  paymentMethod: PaymentMethodDto;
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

// --- Payments / Stripe Connect ---------------------------------------------

/**
 * Single-mode summary of a store's checkout. The richer truth is
 * `StoreDto.paymentMethods` (which can have both on at once); this field
 * is just convenient for header pills and "are we live?" badges.
 */
export type PaymentModeDto = 'pay_at_pickup' | 'stripe';

export interface StripeStatusDto {
  connected: boolean;
  accountId: string | null;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  requirementsDue: string[];
  paymentMode: PaymentModeDto;
}

export interface StripeOnboardingLinkDto {
  url: string;
  expiresAt: string;
}

/**
 * Returned from checkoutPickup. If the store accepts cards, `payment` is set
 * and the storefront must complete it via Stripe Elements. Otherwise the
 * order is already in `confirmed` state and the storefront jumps straight
 * to the confirmation page.
 */
export interface OrderWithPaymentDto {
  order: OrderDto;
  payment: {
    clientSecret: string;
    publishableKey: string;
    stripeAccountId: string;
  } | null;
}

// --- Admin: product CRUD ---------------------------------------------------

export type UnitOfMeasureDto = 'each' | 'lb' | 'oz' | 'kg' | 'g' | 'pack';

export interface CreateProductInput {
  name: string;
  slug?: string;        // auto-generated from name if omitted
  sku: string;
  description?: string;
  brand?: string;
  categoryId?: string | null;
  unitOfMeasure: UnitOfMeasureDto;
  imageUrls?: string[];
  tags?: string[];
  allergens?: string[];
  priceCents: number;
  compareAtPriceCents?: number | null;
  initialStock?: number;          // seeds the default inventory level
  lowStockThreshold?: number;
}

export interface UpdateProductInput {
  name?: string;
  slug?: string;
  sku?: string;
  description?: string | null;
  brand?: string | null;
  categoryId?: string | null;
  unitOfMeasure?: UnitOfMeasureDto;
  imageUrls?: string[];
  tags?: string[];
  allergens?: string[];
  priceCents?: number;
  compareAtPriceCents?: number | null;
  status?: 'draft' | 'active' | 'archived';
  lowStockThreshold?: number;
}

export interface AdminProductDto {
  id: string;
  slug: string;
  sku: string;
  name: string;
  description: string | null;
  brand: string | null;
  categoryId: string | null;
  unitOfMeasure: UnitOfMeasureDto;
  imageUrls: string[];
  tags: string[];
  allergens: string[];
  status: 'draft' | 'active' | 'archived';
  defaultVariant: {
    id: string;
    sku: string;
    priceCents: number;
    compareAtPriceCents: number | null;
  } | null;
  inventory: {
    quantityOnHand: number;
    quantityReserved: number;
    lowStockThreshold: number;
  } | null;
}

// --- Media (S3 presigned upload) -------------------------------------------

export interface MediaPresignInput {
  filename: string;
  contentType: string;
  /** Optional namespace under which to store the object, e.g. "products". */
  kind?: 'products' | 'categories' | 'storefront';
}

export interface MediaPresignDto {
  /** URL the client PUTs the file body to. Includes a short-lived signature. */
  uploadUrl: string;
  /** The S3 object key (path inside the bucket). */
  key: string;
  /** Public URL once the upload completes — store this in product.imageUrls. */
  publicUrl: string;
  /** Seconds the uploadUrl remains valid. */
  expiresIn: number;
}

// --- Catalog import service ------------------------------------------------

export type ImportSubmissionStatusDto =
  | 'new'
  | 'in_review'
  | 'cleaning'
  | 'ready_to_import'
  | 'imported'
  | 'rejected'
  | 'archived';

export type ImportFileKindDto = 'xlsx' | 'csv' | 'pdf' | 'image' | 'other';

export type ImportRowStatusDto =
  | 'raw'
  | 'mapped'
  | 'edited'
  | 'ready'
  | 'skipped'
  | 'imported'
  | 'error';

export interface ImportFileDto {
  id: string;
  kind: ImportFileKindDto;
  filename: string;
  sizeBytes: number;
  publicUrl: string;
  parsedRowCount: number;
  parserNote: string | null;
}

export interface ImportSubmissionDto {
  id: string;
  storeName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string | null;
  notes: string | null;
  status: ImportSubmissionStatusDto;
  targetStoreId: string | null;
  targetStoreSlug: string | null;
  reviewedByUserId: string | null;
  importedAt: string | null;
  createdAt: string;
  files: ImportFileDto[];
  rowCounts: {
    total: number;
    ready: number;
    error: number;
    imported: number;
  };
}

export interface MappedProductRow {
  name: string;
  sku?: string;
  brand?: string;
  description?: string;
  /** Category slug — the commit step resolves to an id within the target store. */
  categorySlug?: string;
  unitOfMeasure: UnitOfMeasureDto;
  priceCents: number;
  compareAtPriceCents?: number | null;
  initialStock?: number;
  lowStockThreshold?: number;
  tags?: string[];
  allergens?: string[];
}

export interface ImportStagingRowDto {
  id: string;
  fileId: string;
  rowIndex: number;
  originalJson: Record<string, unknown>;
  mappedJson: Partial<MappedProductRow>;
  status: ImportRowStatusDto;
  errorMessage: string | null;
  importedProductId: string | null;
}

export interface CreateImportSubmissionInput {
  storeName: string;
  contactName: string;
  contactEmail: string;
  contactPhone?: string;
  notes?: string;
  files: Array<{
    filename: string;
    contentType: string;
    sizeBytes: number;
  }>;
}

export interface CreateImportSubmissionDto {
  submission: ImportSubmissionDto;
  uploads: Array<{
    fileId: string;
    filename: string;
    uploadUrl: string;
    publicUrl: string;
    expiresIn: number;
  }>;
}

export interface CommitImportInput {
  /** If targetStoreId is null, the API creates a new store under storeName/slug. */
  targetStoreId: string | null;
  /** When creating a new store, this slug is used. */
  newStoreSlug?: string;
  /** Only rows with status='ready' are committed regardless. */
}

export interface CommitImportDto {
  storeId: string;
  storeSlug: string;
  productsCreated: number;
  rowsSkipped: number;
  rowsErrored: number;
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
