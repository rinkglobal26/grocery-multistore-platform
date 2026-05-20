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
  DEPLOYMENT.md    Step-by-step local + beta deployment guide (start here for setup)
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
- **Admin catalog CRUD**: create / edit / archive products, including drag-and-drop image upload (direct-to-S3 via presigned PUT), category and unit-of-measure pickers, tags, allergens, sale pricing, initial stock
- **Admin dashboard**: revenue today, orders today, open orders count, low-stock count, recent orders, top products last 7 days, low-stock alerts
- **Stripe Connect (Express) onboarding** with per-store connected accounts, direct charges, 2% application fee, signed webhooks
- **Dual-mode checkout**: customers pick *Pay online with card* (Stripe Elements, no off-site redirect) or *Pay at pickup* — store admin toggles which methods are offered
- **Catalog import service**: public intake at `/onboard` where a prospective store owner drops their existing Excel / CSV / PDF / photo catalog. The platform team parses Excel & CSV automatically, cleans rows in a spreadsheet-style review UI, then commits the cleaned data into a real store (with products, variants, inventory levels, and categories) in one transaction
- Module gate (`@RequiresModule('...')`) returning 404 when off
- `@StaffOnly()` guard requiring a valid JWT on admin write endpoints (catalog mutations, media presign, Stripe Connect)

## Try the demo flow

After `pnpm dev` is running and the seed is loaded:

1. **Browse** http://greenmart.localhost:3000 — the storefront loads with Green Mart branding and the CMS-driven home page.
2. **Pick a product** — click into a category (e.g. Produce), then any product. Hit *Add to cart*. The cart-count badge in the header updates.
3. **Open the cart** at http://greenmart.localhost:3000/cart — adjust quantities, see line totals and subtotal. Click *Checkout*.
4. **Place the pickup order** — choose a slot, confirm the customer details (pre-filled for demo), hit *Place pickup order*. You land on the confirmation page with the order number and pickup window. No payment required — it's pay-at-pickup.
5. **See it in admin** at http://admin.localhost:3001 — sign in (`owner@greenmart.test` / `password123`). The dashboard shows revenue today went up, the order is in *Recent orders*, and any products that dropped below threshold are in *Low-stock alerts*.
6. **Advance the order** — click the order number → *Mark picking* → *Mark packed* → *Mark ready* → *Mark delivered*. Each click moves the state machine; cancelling restores stock and frees the slot.
7. **Adjust inventory** at http://admin.localhost:3001/inventory — click *Adjust* on any row, enter a delta (e.g. `+50` received, or `-3` shrink), pick a reason. The dashboard's low-stock count and the storefront's "out of stock" badges update on the next page load.
8. **Add a new product** at http://admin.localhost:3001/catalog/new — drop in an image (uploaded directly to MinIO via presigned PUT, no API streaming), set name/SKU/price/initial stock, hit *Create*. The new product appears in the storefront category list immediately and the inventory page shows the seeded stock.
9. **Edit or archive** any product from the catalog list. Archiving hides the product from the storefront while keeping past orders intact (variants are referenced by order lines, so they can't be hard-deleted).

That's the full vertical slice: catalog → cart → order → fulfillment → inventory management → dashboard → catalog CRUD with image upload, all enforced by tenant-scoped RLS.

## Onboarding a real store via the catalog import service

Small grocers rarely have clean product data anywhere — the data is in
spreadsheets, distributor invoices, paper price lists, or just in someone's
head. The import service turns "send us whatever you've got" into a real
storefront in a couple of hours.

End-to-end flow:

1. **Owner submits.** The store owner visits `admin.localhost:3001/onboard`
   (or in production, `admin.groceryos.app/onboard`). It's a public page —
   no signup required. They enter their store name + contact info, drag in
   one or more files (Excel, CSV, PDF, or photos), and hit *Send it over*.
   Files upload directly to S3/R2 via presigned PUTs.

2. **Platform team triages.** A `submission` row lands at
   `/platform/imports`. We see all incoming submissions in a queue with
   status badges (`new`, `cleaning`, `imported`, etc.).

3. **Parse the spreadsheet files.** On the submission detail page, click
   *Parse files*. The API reads each Excel/CSV from S3, runs a header
   matcher (e.g. "Product Name", "Item", "Title" all map to `name`;
   "Price", "Sell Price", "Retail" all map to `priceCents`), normalizes
   units of measure (`lbs` → `lb`, `each`/`ea`/`ct` → `each`), and
   creates one `staging_row` per data row with both the original cell
   map and the canonical mapping. PDFs and images are stored but flagged
   for manual transcription for now.

4. **Clean.** The review UI shows every row in a spreadsheet-style table.
   Click any cell to edit: name, brand, category (auto-creates the
   category in the destination store if it doesn't exist), unit of measure,
   price, initial stock. Rows that fail validation (missing name or price)
   are highlighted red with an error message. Use the *Skip* button for
   anything you don't want to import.

5. **Mark ready & commit.** Click *Validate & mark ready* to flip all
   passing rows to `ready` status. Pick or create a target store slug,
   then click *Commit N rows*. The API runs everything inside a single
   RLS-scoped transaction: creates the store (if new), upserts categories,
   creates products + default variants + inventory rows + initial-stock
   adjustments. Failed rows stay in `error` state for a retry; successful
   rows are linked to the products they became.

6. **Hand off.** The new store is live at `<slug>.groceryos.app`. The
   owner can sign in to the admin (you've already created them as an
   owner-role membership) and start adding photos via the existing
   catalog CRUD, hook up Stripe Connect, draw delivery zones, etc.

The parser tolerates messy real-world data: dollar signs in price columns,
mixed thousand-separator conventions (`1,250.50` and `1.250,50` both work),
extra whitespace, missing columns, multi-sheet workbooks (uses the first
sheet, notes the count of others). What it can't auto-detect, the reviewer
fixes inline — most submissions become a clean catalog in 10–20 minutes of
human cleanup, vs. asking the owner to manually re-key every product.

## Wiring up Stripe locally

The platform ships with a working Stripe Connect integration but stays in
pay-at-pickup-only mode until you give it real Stripe keys. Here's the path
to a full online-payment demo:

1. Create a Stripe test account at https://dashboard.stripe.com — no
   real bank details needed for test mode.
2. Grab your test **Secret key** and **Publishable key** from the Stripe
   dashboard → Developers → API keys. Drop them into `.env`:
   ```
   STRIPE_SECRET_KEY=sk_test_...
   STRIPE_PUBLISHABLE_KEY=pk_test_...
   ```
3. In a second terminal, install the Stripe CLI and forward webhooks to
   the API:
   ```bash
   stripe listen --forward-to localhost:4000/v1/webhooks/stripe
   ```
   The CLI prints a `whsec_...` value — paste that into `.env` as
   `STRIPE_WEBHOOK_SECRET` and restart the API.
4. Restart `pnpm dev`. Sign in to the admin and open *Settings* — you'll
   see the **Stripe Connect** card with a *Connect Stripe* button.
5. Click *Connect Stripe*. The platform creates an Express connected
   account for Green Mart and redirects you into Stripe's hosted
   onboarding flow. In test mode you can click through with the
   "Use test data" link Stripe provides.
6. After onboarding, you're back on the settings page with charges
   enabled. Flip on **Pay online with card** (you can leave **Pay at
   pickup** on too).
7. On the storefront, the checkout page now offers both payment options.
   Pick *Pay online with card*. Enter the test card `4242 4242 4242 4242`
   with any future expiry and any CVC. Submit.
8. The webhook fires, the order's status flips from `pending_payment`
   to `confirmed`, and the confirmation page shows *Paid*. The order also
   shows up in the admin orders queue with `paymentMethod = card`.

If you don't want to deal with Stripe at all right now, leave
`STRIPE_SECRET_KEY` unset — every Stripe-requiring endpoint returns
503 cleanly and stores happily continue with pay-at-pickup. The
StripeService logs a single warning at startup so the dev path is
obvious. Tap into the Stripe CLI's `stripe trigger` command to
simulate `payment_intent.succeeded` / `.payment_failed` without going
through the UI when you're testing the webhook handlers themselves.

## A note on image uploads

The MediaService bootstraps the local MinIO bucket on API startup — it creates `groceryos-media` if missing and applies a public-read bucket policy so the storefront browser can load images directly. No manual `mc` commands needed.

Upload flow:

1. Admin browser asks the API for a short-lived presigned PUT URL (`POST /v1/media/presign`).
2. Browser uploads the file body straight to MinIO (`PUT <signed-url>`).
3. The product form is submitted with the public URL in `imageUrls[]`.

This keeps the API stateless and cheap. The exact same code works against Cloudflare R2 or AWS S3 in production — only `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, and `MEDIA_PUBLIC_BASE_URL` change.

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
