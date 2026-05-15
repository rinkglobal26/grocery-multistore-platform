# GroceryOS — Multi-Store Grocery SaaS Platform

A reusable, Whole Foods–style grocery commerce product. One platform, many stores. Each grocery store gets its own branded storefront and admin, while a shared backend handles catalog, orders, payments, and the heavy lifting. Optional modules (delivery, inventory/POS sync, loyalty, subscriptions) can be turned on per store.

---

## 1. Product Vision

The goal is not "a website for one grocery store." The goal is a product you can sell to dozens of small grocery stores, each of whom plugs in their catalog, branding, and operating rules and is live on the web in under an hour.

The reference experience is Whole Foods Market: a clean, photography-driven storefront with strong category navigation, recipes/editorial content, local-store awareness (zip code → nearest store → real prices and stock), and a smooth checkout supporting pickup and delivery. We are recreating that bar of polish, then making it tenant-configurable.

The business model is SaaS: a monthly platform fee per store, plus optional add-on fees for premium modules (delivery dispatch, POS sync, loyalty) and/or a small transaction fee on online orders.

---

## 2. High-Level Architecture

The platform is split into four layers, each independently deployable.

```
┌─────────────────────────────────────────────────────────────────────┐
│                       CUSTOMER STOREFRONT                            │
│  greenmart.groceryos.app   freshbasket.groceryos.app   ...          │
│  (Next.js, server-rendered, tenant resolved by subdomain)            │
└──────────────────────────────┬──────────────────────────────────────┘
                               │
┌──────────────────────────────┴──────────────────────────────────────┐
│                         STORE ADMIN                                  │
│  admin.groceryos.app  →  scoped to the store the user belongs to    │
│  (Next.js, role-based dashboards for store staff)                    │
└──────────────────────────────┬──────────────────────────────────────┘
                               │
┌──────────────────────────────┴──────────────────────────────────────┐
│                  PLATFORM API (shared backend)                       │
│  api.groceryos.app                                                   │
│  Node (NestJS), REST + tRPC, JWT auth, tenant-aware middleware       │
│  Background workers (BullMQ): orders, emails, POS sync, dispatch    │
└──────────────────────────────┬──────────────────────────────────────┘
                               │
┌──────────────────────────────┴──────────────────────────────────────┐
│  PostgreSQL (multi-tenant, store_id on every row)                    │
│  Redis (cache + queues)                                              │
│  S3 / Cloudflare R2 (product images, store assets)                   │
│  Stripe Connect (per-store payouts)                                  │
│  Meilisearch / Typesense (catalog search)                            │
└─────────────────────────────────────────────────────────────────────┘
```

Above all of this sits a fifth surface: the **Platform Super-Admin** (`platform.groceryos.app`). This is for you, the SaaS operator, to onboard new stores, manage plans, see cross-tenant health metrics, and toggle modules.

---

## 3. Multi-Tenancy Strategy

Every grocery store is a **tenant**, identified by a `store_id`. Tenancy is enforced in three places, in this order of strictness.

**Subdomain routing.** The storefront edge middleware reads the `Host` header. `greenmart.groceryos.app` resolves to `store_id = greenmart`, which is loaded once per request and cached. Stores can also bring a custom domain (`shop.greenmart.com`) which is mapped to the same `store_id` via a `store_domains` table. This is the user-facing piece.

**Database isolation via shared schema + `store_id`.** All tenant-owned tables (`products`, `orders`, `customers`, `inventory`, etc.) carry a `store_id` column with a NOT NULL constraint and a composite index on `(store_id, ...)`. Postgres Row-Level Security (RLS) policies enforce that every query filters by the current tenant — this means a bug in application code cannot leak data across stores, because the database itself refuses to return it. The API sets `SET LOCAL app.current_store_id = '...'` on each transaction, and RLS policies read that setting.

**API-layer tenant guard.** A NestJS middleware extracts the tenant from the JWT (for admins) or subdomain (for storefront), attaches it to the request, and any handler that touches tenant data is decorated with `@TenantScoped`. Cross-tenant access is impossible without an explicit `@Platform` decorator, which only super-admin endpoints carry.

Shared/non-tenant data (the module registry, plan definitions, the platform super-admin's user table) lives in tables without a `store_id` and is excluded from RLS.

This shared-schema-with-RLS approach scales to thousands of small stores cheaply, while keeping migrations and analytics simple. If a store ever grows large enough to need physical isolation, that store can be migrated to its own database — the application is written so this is a config change, not a rewrite.

---

## 4. Tech Stack

Frontend uses **Next.js 14 with the App Router** for both the customer storefront and store admin. Server components let us render product pages and category pages on the server for fast first paint and SEO, which matters for grocery storefronts that need to rank for "[neighborhood] grocery delivery." Tailwind CSS handles styling, with a per-tenant theme layer (CSS variables) so each store can override brand colors, typography, and accent shapes without forking code.

Backend is **Node.js with NestJS**. NestJS gives us first-class modules, dependency injection, and decorators that make the tenant-guard and module-flag patterns clean. The API exposes REST for public endpoints (used by the storefront) and tRPC for the admin app, which gets end-to-end type safety. Prisma is the ORM, with Postgres RLS layered on top of its queries.

PostgreSQL 15+ is the primary store. Redis handles caching (product detail pages, category trees), session storage for the admin, and is the queue backend for BullMQ workers. Meilisearch provides catalog search with typo tolerance and instant filters — much cheaper and faster than running Elasticsearch for our scale.

Stripe Connect handles payments. Each store onboards as a connected account, which keeps payouts, tax handling, and chargeback exposure on the store, not on the platform. The platform takes its cut via Stripe's application fee.

Object storage is Cloudflare R2 (or S3) for product images and store assets, fronted by a CDN.

Email goes through Resend or Postmark for transactional, and SendGrid for marketing if a store enables the loyalty module.

Everything ships in Docker, deployed to a single platform (Fly.io, Render, or AWS ECS) — the storefront and admin can also live on Vercel if you want zero-ops for the frontends.

---

## 5. Customer Storefront

The storefront is what shoppers see. It's the part that has to feel as polished as Whole Foods.

The home page leads with a hero shopper-area picker ("Enter your zip to see local stock and prices"), a weekly-deals carousel, curated category tiles (Produce, Bakery, Meat & Seafood, Pantry, Frozen, Wine & Beer, Prepared Foods, Pet, Household), and an editorial strip (recipes, "in season this week," store events). Every section is content-managed from the store admin — staff can rearrange, replace images, and publish without an engineer.

Browse is a faceted category page with filters (dietary tags, brand, price, on sale, in stock now), sort options, and an infinite-scroll product grid. Each product card shows photo, name, unit price (per lb / per oz / per each), price, sale badge, and a quick-add button. Product detail pages include image gallery, nutrition facts, ingredients, allergens, "often bought with" recommendations, and reviews.

Search is instant and typo-tolerant via Meilisearch, with category and brand suggestions inline.

Cart is persistent across sessions for logged-in shoppers, and saved by cookie for guests. The cart panel shows substitution preferences ("if out of stock, allow swap" / "refund only") per line item — critical for grocery, where stockouts during picking are routine.

Checkout supports three fulfillment modes (the store admin chooses which to enable):
- **In-store pickup** — pick a time slot, pay online, walk in.
- **Local delivery** — address validation against the store's delivery zones, slot selection, delivery instructions.
- **Curbside** — pickup variant, plus license plate / vehicle description.

Payment is Stripe (cards, Apple Pay, Google Pay). EBT/SNAP is a planned module for a later phase since it requires extra compliance.

Account area covers order history with re-order, saved addresses, payment methods, dietary preferences (used to personalize product surfacing), and — if the loyalty module is on — points balance and rewards.

Everything is responsive-first; the majority of grocery traffic on these sites will be mobile.

---

## 6. Store Admin

The admin is where store staff run their operation. It's a single Next.js app at `admin.groceryos.app`, scoped by the staff member's store membership.

**Dashboard.** Orders today, revenue today, pending picks, low-stock alerts, late deliveries. Designed so a store manager can open it once an hour and see what needs attention.

**Catalog.** Products, variants, categories, collections, brands. Bulk import via CSV (essential — most small grocers maintain inventory in spreadsheets). Image upload with auto-crop. Per-product unit-of-measure config (each, lb, oz, case). Compliance metadata (allergens, country of origin, organic certification).

**Inventory.** Real-time stock levels per location. Manual adjustments with reason codes (received, sold, shrink, transfer). Low-stock thresholds and automated reorder suggestions. If the Inventory/POS Sync module is enabled, this becomes a live read from the POS instead of a manual ledger.

**Orders.** Tabbed by state (new → picking → packed → ready → out for delivery → delivered). The picking view is mobile-optimized for staff using phones in-aisle: it shows the pick list grouped by aisle, with substitution rules clearly flagged. A "scan to confirm" flow uses the phone camera. Refunds, partial refunds, and customer notes are first-class.

**Customers.** Profile, order history, lifetime value, contact. Notes for staff ("prefers paper bags"). Segmentation tags.

**Marketing.** Banners, featured categories, promo codes, email campaigns (if loyalty module is on). Schedule things to go live and expire automatically.

**Storefront editor.** What appears on the home page, in what order, with what images and copy. No code, just blocks. A "preview as customer" button shows the storefront with unpublished changes overlaid.

**Settings.** Store hours, holidays, fulfillment options, delivery zones (drawn on a map), pickup slots, tax setup, Stripe Connect status, branding (logo, colors, fonts), domain, staff roles.

Role-based access: **Owner** sees everything including finances; **Manager** runs day-to-day; **Picker** sees only the orders queue; **Marketing** sees catalog and campaigns but not finances.

---

## 7. Platform Backend

The shared backend is one NestJS app, organized as feature modules. Each module owns its routes, services, jobs, and Prisma access. Tenant scoping is enforced at the module boundary.

Core modules: **Auth** (JWT, refresh tokens, OAuth for Google/Apple sign-in on the storefront, magic links for staff), **Stores** (tenant CRUD, domains, settings), **Catalog** (products, variants, categories, search indexing), **Inventory** (stock levels, adjustments, reservations), **Orders** (cart, checkout, order lifecycle, refunds), **Customers** (profiles, addresses, preferences), **Payments** (Stripe Connect integration, payouts, refunds), **Notifications** (email/SMS templates, sending), **Storefront-Content** (home page blocks, banners, editorial pages), **Media** (image upload, transforms, CDN URLs), **Analytics** (event ingestion, reports).

Background work runs on BullMQ: order state transitions, inventory reservations expiring after 15 minutes, search index updates, email sending, POS sync polling, route optimization for delivery batches.

The API is versioned (`/v1`), documented with OpenAPI, and uses a consistent envelope for errors. Every request is correlation-ID logged so a single customer order can be traced across storefront → API → worker → email send.

---

## 8. Module System

This is what makes the platform a product, not a project. Every non-core feature is a **module** that a store can enable or disable from settings. A module has:

- A flag in the `store_modules` table (`store_id`, `module_key`, `enabled`, `config` JSON).
- A backend feature module gated by a `@RequiresModule('inventory-pos-sync')` decorator. Endpoints return 404 if the module is off for that tenant.
- A frontend gate: storefront and admin check the module flag (loaded once per session) and conditionally render UI.
- A billing hook: enabling a paid module attaches a Stripe subscription item to the store's platform subscription.
- A migration: enabling a module can require setup steps (e.g. connecting POS credentials), surfaced as a wizard.

The two modules we are designing for first:

### 8a. Inventory & POS Sync Module

The grocery problem this solves: most small stores already have a POS (Square, Clover, Lightspeed, Toast for prepared-foods areas, NCR). The online catalog must reflect what's actually on the shelf, or the picking experience falls apart with frequent stockouts and substitutions.

This module provides an adapter layer with per-POS connectors. For the launch set, we support **Square** and **Clover** because they dominate the independent-grocer market and both have well-documented inventory APIs. Each connector implements a common interface (`fetchCatalog`, `fetchStockLevels`, `subscribeToWebhooks`, `pushPriceUpdate`).

Sync is bi-directional and conflict-resolved by a configurable winner: usually the POS is authoritative for stock and prices, while the platform owns online-only metadata (product description, photos, dietary tags, online category placement). Webhooks from the POS push real-time stock decrements; a fallback hourly poll catches anything missed. The store admin shows the last successful sync timestamp prominently — if it ever goes stale, staff need to know immediately.

A "manual mode" remains available for stores without a supported POS: they manage inventory directly in the admin.

The data model adds a `pos_connections` table (`store_id`, `provider`, `credentials_encrypted`, `last_synced_at`), and every product gets an optional `pos_external_id`. Inventory updates flow through a single `InventoryService.applyDelta` so they're auditable regardless of source.

### 8b. Delivery & Local Pickup Module

Most small grocers don't run their own delivery fleet — they use a mix of in-house drivers for tight loops and third-party services (DoorDash Drive, Uber Direct) for overflow. This module supports both.

**Delivery zones** are drawn on a map in the admin, with per-zone delivery fees, minimum order amounts, and slot availability. The storefront uses the customer's address to determine which zones it falls into and what slots are available.

**Slot management** uses a capacity model: each slot has a max number of orders and a max picking-hours load. The system blocks slot booking when either limit is hit, so the store can't oversell its picking capacity on a Saturday.

**Dispatch** is the operational core. When an order moves to "ready for delivery," it enters the dispatch queue. The store can:
- Assign to an in-house driver from a roster (driver app: a stripped-down PWA showing the day's route).
- Auto-dispatch to DoorDash Drive or Uber Direct via their APIs — the platform requests a quote, the store admin sets a max-acceptable price, and orders auto-tender to whichever is cheapest under the cap.
- Hold for manual handling.

**Routing.** For in-house drivers with multiple deliveries, the platform calls a routing API (OSRM or Mapbox Optimization) to sequence stops and provide an ETA per stop. Customers get an SMS with a live-tracking link as their order goes out.

**Pickup** uses the same slot model but doesn't need routing. The admin gets a notification when a customer arrives (the customer taps "I'm here" in their order page), staff brings the order out, and the order auto-marks delivered.

The data model adds `delivery_zones`, `delivery_slots`, `delivery_assignments`, `drivers`, and `dispatch_providers`.

### Future modules (designed for, built later)

- **Loyalty & Coupons** — points, tiers, store-specific campaigns.
- **Subscriptions** — weekly produce boxes, recurring staples.
- **EBT/SNAP** — for stores serving SNAP-eligible customers (USA-specific compliance work).
- **B2B / Wholesale** — for stores supplying restaurants or small shops, with negotiated pricing.
- **Marketplace** — letting local farms/bakeries list on the store with revenue share.

---

## 9. Data Model (Key Tables)

Below is the core schema. All tenant-owned tables include `store_id`, `created_at`, `updated_at`. Indexes and foreign keys omitted for brevity.

| Table | Purpose | Key columns |
|---|---|---|
| `stores` | One row per tenant grocery store | `id`, `slug`, `name`, `plan`, `stripe_account_id`, `branding_json`, `status` |
| `store_domains` | Subdomain + custom domain mapping | `store_id`, `domain`, `is_primary`, `ssl_status` |
| `store_modules` | Which modules are on per store | `store_id`, `module_key`, `enabled`, `config_json` |
| `users` | All humans (shoppers and staff) | `id`, `email`, `password_hash`, `email_verified_at` |
| `store_memberships` | Staff-to-store with role | `user_id`, `store_id`, `role` (owner/manager/picker/marketing) |
| `customers` | Shopper profile, per store | `id`, `store_id`, `user_id`, `default_address_id`, `preferences_json` |
| `addresses` | Customer addresses | `id`, `customer_id`, `line1`, `city`, `postal_code`, `geo_point` |
| `categories` | Tree of categories | `id`, `store_id`, `parent_id`, `slug`, `name`, `image_url` |
| `products` | The catalog | `id`, `store_id`, `sku`, `pos_external_id`, `name`, `description`, `category_id`, `brand`, `unit_of_measure`, `image_urls`, `tags`, `status` |
| `product_variants` | Sizes/pack options | `id`, `product_id`, `name`, `sku`, `price_cents`, `compare_at_price_cents` |
| `inventory_levels` | Stock per variant per location | `variant_id`, `location_id`, `quantity_on_hand`, `quantity_reserved` |
| `inventory_adjustments` | Audit trail | `id`, `store_id`, `variant_id`, `delta`, `reason`, `source`, `user_id` |
| `carts` | Active carts | `id`, `store_id`, `customer_id`, `expires_at` |
| `cart_items` | Cart lines | `cart_id`, `variant_id`, `quantity`, `substitution_pref` |
| `orders` | Confirmed orders | `id`, `store_id`, `customer_id`, `number`, `status`, `subtotal_cents`, `tax_cents`, `delivery_fee_cents`, `tip_cents`, `total_cents`, `fulfillment_type`, `slot_id` |
| `order_items` | Order lines, immutable | `order_id`, `variant_id`, `quantity`, `unit_price_cents`, `picked_quantity`, `substitution_variant_id` |
| `payments` | Stripe charges/refunds | `id`, `order_id`, `provider`, `provider_id`, `amount_cents`, `status` |
| `delivery_zones` | Per-store delivery areas | `id`, `store_id`, `polygon`, `fee_cents`, `min_order_cents` |
| `delivery_slots` | Pickup/delivery time slots | `id`, `store_id`, `starts_at`, `ends_at`, `capacity`, `type` |
| `delivery_assignments` | Order ↔ driver/provider | `order_id`, `provider`, `external_id`, `driver_id`, `status` |
| `drivers` | In-house drivers | `id`, `store_id`, `user_id`, `vehicle`, `active` |
| `pos_connections` | POS credentials | `id`, `store_id`, `provider`, `credentials_encrypted`, `last_synced_at` |
| `storefront_blocks` | Home page blocks | `id`, `store_id`, `kind`, `position`, `content_json`, `published_at` |
| `audit_log` | Who did what | `id`, `store_id`, `actor_user_id`, `action`, `entity`, `before_json`, `after_json` |

Postgres extensions used: `pgcrypto` (UUIDs), `postgis` (delivery zone polygons, geo lookups), `pg_trgm` (admin search).

---

## 10. Security & Compliance

Tenant isolation is enforced at the database via RLS as described in §3 — the single most important security property of the platform.

Authentication uses bcrypt password hashing, JWT access tokens (15-minute expiry) with refresh tokens (rotating, 30-day), and rate limiting on auth endpoints. Storefront supports passwordless magic links and OAuth. Staff accounts require 2FA above the Picker role.

PCI scope is minimized by keeping card data exclusively in Stripe — the platform never sees PANs. Stripe Connect's onboarding handles store KYC.

PII protection: customer addresses and contact info are encrypted at rest (column-level encryption for sensitive fields), and access is logged. Customers can request export and deletion from their account page (GDPR/CCPA).

Audit logging covers every admin write action with before/after snapshots, queryable by the platform super-admin and the store owner.

Secrets (Stripe keys, POS credentials, SMTP) are stored in a secrets manager (AWS Secrets Manager / Doppler), never in the database in plaintext. Per-store POS credentials are encrypted with a per-store envelope key.

---

## 11. Theming & White-Labeling

Each store gets a `branding_json` field on `stores` with: primary color, secondary color, accent color, font pair, logo URL, favicon URL, hero style preset, and CSS overrides. The storefront's root layout reads this and emits CSS variables. Tailwind utilities resolve to these variables, so the entire UI re-themes without recompiling.

Three hero presets ship out of the box: "Editorial" (Whole Foods–style large photography), "Promotional" (bold sale banner), and "Minimal" (clean product-grid focus). Stores pick one in settings.

Email templates are similarly themed — header logo, color accents, footer details.

The product is sold as `groceryos.app` subdomains by default. On higher plans, stores can map a custom domain; the platform provisions SSL via Let's Encrypt and serves the storefront with the store's branding and zero platform branding.

---

## 12. Monorepo Layout (for the upcoming code scaffold)

```
grocery-multistore-platform/
├── apps/
│   ├── storefront/        # Next.js — customer-facing, multi-tenant by subdomain
│   ├── admin/             # Next.js — store staff dashboard
│   ├── platform/          # Next.js — super-admin (you, the SaaS operator)
│   └── api/               # NestJS — shared backend API + workers
├── packages/
│   ├── db/                # Prisma schema, migrations, seed scripts
│   ├── ui/                # Shared React components (buttons, cards, forms)
│   ├── config/            # Shared TS configs, ESLint, Tailwind preset
│   ├── modules/           # Module manifests + frontend gates
│   ├── pos-adapters/      # Square, Clover connectors implementing common interface
│   ├── delivery/          # Routing helpers, zone geometry utils
│   └── types/             # Shared TypeScript types from Prisma + DTOs
├── infra/
│   ├── docker/            # Dockerfiles per app
│   ├── compose/           # docker-compose.yml for local dev
│   └── terraform/         # Production infra (optional, later phase)
├── docs/
│   ├── ARCHITECTURE.md    # this document
│   ├── ONBOARDING.md      # how a new store goes live
│   └── MODULES.md         # how to build a new module
├── package.json           # workspaces root
├── turbo.json             # Turborepo pipeline
└── README.md
```

Tooling: pnpm workspaces, Turborepo for build orchestration, Prisma for the DB, Vitest for unit tests, Playwright for end-to-end. CI on GitHub Actions: lint → typecheck → test → build → preview deploy per PR.

---

## 13. Roadmap (Phased Build)

**Phase 0 — Foundation (Week 1–2).** Monorepo scaffold, Prisma schema, auth (storefront + admin), tenant resolution by subdomain, platform super-admin to create stores, store admin shell with role-based access.

**Phase 1 — Catalog & Browse (Week 3–4).** Product CRUD, categories, image upload, search indexing, customer storefront home + browse + product detail. Theming layer.

**Phase 2 — Cart & Checkout (Week 5–6).** Cart, address book, Stripe Connect onboarding for stores, checkout for pickup orders only, order confirmation emails, order admin queue.

**Phase 3 — Delivery & Pickup Module (Week 7–8).** Delivery zones, slot management, in-house driver app, basic dispatch. DoorDash Drive integration as a stretch in this phase.

**Phase 4 — Inventory & POS Sync Module (Week 9–10).** Inventory ledger, manual mode complete. Square adapter as the first POS integration. Clover as a follow-up.

**Phase 5 — Polish & Launch (Week 11–12).** Storefront content editor, marketing tools (banners, promo codes), customer-facing order tracking, performance pass, accessibility audit, security review, onboarding wizard for new stores. Beta with 2–3 friendly grocery stores.

**Post-launch.** Loyalty module, subscriptions, additional POS adapters, mobile apps (React Native, sharing the same API), B2B/wholesale.

---

## 14. Open Questions for You

Before scaffolding code, a few decisions worth confirming:

1. **Hosting target.** Vercel + Fly.io (fast, easy, costs scale with usage) vs. all-in on AWS (more control, more ops work)?
2. **Geography.** US-only at launch, or design for multi-country from day one (tax, currency, address formats)?
3. **POS priority.** Square first, or Clover first? Whichever a known target customer uses should win.
4. **Pricing model.** Flat monthly per store, percent of GMV, or hybrid? Affects how billing is wired.
5. **Brand.** Working name "GroceryOS" is a placeholder — happy to swap before any of it lands in code.

Answer these (or say "you pick") and I'll generate the monorepo scaffold next.
