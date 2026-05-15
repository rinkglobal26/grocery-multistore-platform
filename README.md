# GroceryOS

Multi-tenant SaaS grocery commerce platform. One backend, many storefronts.

This repo is the working monorepo for the platform described in
[`ARCHITECTURE.md`](./ARCHITECTURE.md). It contains a customer storefront,
a store-staff admin, a shared NestJS API, a Prisma data layer with
Postgres Row-Level Security for hard tenant isolation, and the first two
optional modules (Inventory & POS Sync, Delivery & Pickup).

## What's here

```
apps/
  storefront/      Next.js — customer storefront, tenant resolved by subdomain
  admin/           Next.js — store-staff dashboard
  api/             NestJS  — REST API, tenant middleware, RLS-aware Prisma
packages/
  db/              Prisma schema + RLS migration + seed
  ui/              Shared React components (Button, ProductCard, PriceTag…)
  types/           DTOs shared between API and Next apps
  modules/         Module registry (the catalogue of toggleable features)
  pos-adapters/    Square + Clover adapter interface (stubs)
  config/          Shared tsconfigs + Tailwind preset
infra/
  compose/         docker-compose for local Postgres + Redis + Meilisearch + MinIO
  docker/          Production Dockerfile for the API
docs/
  ONBOARDING.md    How a new store goes live
  MODULES.md       How to build a new module
ARCHITECTURE.md    Full product/architecture doc — start here
```

## Prerequisites

- Node 20+
- pnpm 9 (`corepack enable && corepack prepare pnpm@latest --activate`)
- Docker (for local Postgres / Redis / etc.)

## First-time setup

```bash
# 1. Install dependencies
pnpm install

# 2. Bring up infra
pnpm docker:up

# 3. Configure env
cp .env.example .env
# (defaults work for local dev as-is)

# 4. Generate Prisma client + apply migrations + seed demo store
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

The seed creates one demo store, **Green Mart**, with sample products,
delivery slots, and an owner user.

## Run it

```bash
pnpm dev   # starts api (4000), storefront (3000), admin (3001) in parallel
```

Then open:

| Surface       | URL                                | Notes |
| ------------- | ---------------------------------- | ----- |
| Storefront    | http://greenmart.localhost:3000    | Tenant resolved from `greenmart.` subdomain |
| Admin         | http://admin.localhost:3001        | Sign in: `owner@greenmart.test` / `password123` |
| API           | http://localhost:4000/v1/health    | JSON health check |
| Prisma Studio | `pnpm --filter @groceryos/db prisma:studio` | Browse DB |
| Meilisearch   | http://localhost:7700              | Search UI |
| MinIO console | http://localhost:9001              | S3-compatible storage |

> **Why `*.localhost`?** Most modern browsers (Chrome, Firefox, Safari)
> route any `*.localhost` hostname to 127.0.0.1 without `/etc/hosts`
> changes. The storefront middleware reads the subdomain to pick the
> tenant. To test a second store, edit `packages/db/src/seed.ts` and
> add another store + domain.

## What works today

- Tenant resolution by subdomain in storefront + by JWT/header in admin
- Postgres RLS enforcing tenant isolation at the DB layer
- Catalog: categories, products, variants, inventory levels
- Storefront: home page rendered from CMS-lite blocks, browse, product detail, search
- **Cart**: client-side cart with localStorage session key, add/qty/remove, live count badge in the header
- **Pickup checkout**: slot picker, guest customer form, "pay at pickup" order placement (one transaction reserves slot capacity, decrements stock, writes inventory adjustments)
- **Order confirmation page** with itemization and pickup window
- **Admin orders**: list + detail view with status-advance state machine (pickup ladder: confirmed → picking → packed → ready → delivered; cancellation restores stock and frees the slot)
- **Admin inventory**: list with on-hand / reserved / threshold, low-stock badges, manual ± adjustment form with reason codes
- **Admin dashboard**: revenue today, orders today, open orders count, low-stock count, recent orders, top products last 7 days, low-stock alerts
- Module gate (`@RequiresModule('...')`) returning 404 when off

## Try the demo flow

After `pnpm dev` is running and the seed is loaded:

1. **Browse** http://greenmart.localhost:3000 — the storefront loads with Green Mart branding and the CMS-driven home page.
2. **Pick a product** — click into a category (e.g. Produce), then any product. Hit *Add to cart*. The cart-count badge in the header updates.
3. **Open the cart** at http://greenmart.localhost:3000/cart — adjust quantities, see line totals and subtotal. Click *Checkout*.
4. **Place the pickup order** — choose a slot, confirm the customer details (pre-filled for demo), hit *Place pickup order*. You land on the confirmation page with the order number and pickup window. No payment required — it's pay-at-pickup.
5. **See it in admin** at http://admin.localhost:3001 — sign in (`owner@greenmart.test` / `password123`). The dashboard shows revenue today went up, the order is in *Recent orders*, and any products that dropped below threshold are in *Low-stock alerts*.
6. **Advance the order** — click the order number → *Mark picking* → *Mark packed* → *Mark ready* → *Mark delivered*. Each click moves the state machine; cancelling restores stock and frees the slot.
7. **Adjust inventory** at http://admin.localhost:3001/inventory — click *Adjust* on any row, enter a delta (e.g. `+50` received, or `-3` shrink), pick a reason. The dashboard's low-stock count and the storefront's "out of stock" badges update on the next page load.

That's the full vertical slice: catalog → cart → order → fulfillment → inventory management → dashboard, all enforced by tenant-scoped RLS.

## What's stubbed (next sprints)

These have schema + route shape but need real implementations:

- Stripe Connect checkout (currently pay-at-pickup only)
- POS sync (`PosSyncService.syncNow` — adapter calls are stubs)
- Dispatch to DoorDash Drive / Uber Direct (delivery module)
- Image upload to S3/R2
- Refresh tokens, 2FA, magic links
- Background workers (BullMQ wired but no consumers yet)
- The platform super-admin app (`apps/platform`)

See `ARCHITECTURE.md` §13 for the full roadmap.

## Daily commands

```bash
pnpm dev               # run everything in parallel
pnpm db:migrate        # apply new Prisma migrations
pnpm db:seed           # reset demo data
pnpm typecheck         # turbo runs tsc across every package
pnpm test              # vitest in api + packages
pnpm docker:down       # stop infra
```

## Deployment target

- Storefront, admin → **Vercel** (one project per app, branch previews)
- API + workers → **Fly.io** (Docker via `infra/docker/Dockerfile.api`)
- Postgres → Fly Postgres or Neon
- Redis → Upstash
- Object storage → Cloudflare R2

## License

Proprietary — © your company.
