# GroceryOS — Deployment Guide

This is the complete playbook to take GroceryOS from a clean machine all the way to a working beta release with every third-party integration wired up. It's written so you can sit down with this document open in one window and follow it end-to-end without prior knowledge of the stack.

The guide has three big parts:

- **Part 1: Local development** — get everything running on your laptop in about 20 minutes, no external accounts required.
- **Part 2: Third-party integrations** — sign up for each external service, configure it, and capture the credentials.
- **Part 3: Beta release** — deploy to production hosting, point a domain at it, and onboard your first real store.

At the end there's a **costs and ops** section and a **troubleshooting** section.

---

## Part 0 — What you need before you start

### Tools to install on your laptop

| Tool | Version | Purpose | How to install |
|---|---|---|---|
| Node.js | 20.x or later | Runs the apps | https://nodejs.org or `nvm install 20` |
| pnpm | 9.x | Package manager | `corepack enable && corepack prepare pnpm@latest --activate` |
| Docker Desktop | latest | Local Postgres, Redis, Meilisearch, MinIO | https://www.docker.com/products/docker-desktop |
| Git | latest | Source control | https://git-scm.com |
| Stripe CLI | latest | Forwards webhooks during local dev | https://docs.stripe.com/stripe-cli |
| Fly.io CLI (`flyctl`) | latest | Deploys the API | https://fly.io/docs/hands-on/install-flyctl/ |
| Vercel CLI | latest | Deploys storefront + admin | `pnpm add -g vercel` |

After installation, verify everything is on your PATH:

```bash
node -v        # v20.x.x
pnpm -v        # 9.x.x
docker -v
git --version
stripe --version
flyctl version
vercel --version
```

### Accounts you'll need to create

You can sign up for these later as each section requires them, but here's the full list so you know what's coming:

| Service | Why | Cost on beta | Sign-up URL |
|---|---|---|---|
| GitHub | Source code + CI | Free | https://github.com/signup | #gmail
| Stripe | Payments + Stripe Connect | Free; transaction fees only | https://dashboard.stripe.com/register | # gmail
| Resend | Transactional email | Free up to 3k emails/mo | https://resend.com/signup | # gmail
| Cloudflare | Object storage (R2) + DNS | $0 storage on free tier (10 GB) | https://dash.cloudflare.com/sign-up | # gmail
| Vercel | Hosting for the two Next.js apps | Free Hobby tier sufficient for beta | https://vercel.com/signup | #github
| Fly.io | Hosting for the NestJS API | $5 credit; ~$5–10/mo for beta | https://fly.io/app/sign-up | #github
| Neon | Managed PostgreSQL | Free up to 0.5 GB | https://console.neon.tech/sign_up | # gmail
| Upstash | Managed Redis | Free up to 10k commands/day | https://console.upstash.com/login | # gmail
| Meilisearch Cloud | Managed search | Free up to 100k docs | https://cloud.meilisearch.com | # gmail

> **Tip on sign-up order:** create the GitHub account first (you'll push the code there), then create everything else as the relevant section asks.

---

# Part 1 — Local development setup

The goal: a working storefront, admin, and API on your laptop with seed data, all running in 20 minutes.

## Step 1.1 — Clone and install

```bash
git clone <your-repo-url> grocery-multistore-platform
cd grocery-multistore-platform
pnpm install
```

The first install takes 1–2 minutes. It installs every package across the monorepo.

## Step 1.2 — Start local infrastructure

We use Docker to run Postgres, Redis, Meilisearch, and MinIO (S3-compatible object storage) locally so your laptop matches production. Make sure Docker Desktop is running, then:

```bash
pnpm docker:up
```

This starts four containers in the background:

| Container | Port | What it is |
|---|---|---|
| `groceryos-postgres-1` | 5432 | PostgreSQL with PostGIS extension |
| `groceryos-redis-1` | 6379 | Redis (cache + job queue) |
| `groceryos-meilisearch-1` | 7700 | Search engine |
| `groceryos-minio-1` | 9000, 9001 | S3-compatible object storage |

Confirm everything is healthy:

```bash
docker compose -f infra/compose/docker-compose.yml ps
```

You want to see four lines with status `Up`.

## Step 1.3 — Configure environment variables

```bash
cp .env.example .env
```

The defaults work for local dev as-is. You do **not** need to change anything yet. We'll add Stripe + Resend keys in later steps; for now the platform runs in pay-at-pickup-only mode with email disabled.

## Step 1.4 — Initialize the database

Generate the Prisma client, apply migrations, then load seed data:

```bash
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

The seed creates one demo store called **Green Mart** with:

- 15 products across 8 categories
- 24 pickup and delivery slots over the next 3 days
- One staff user: `owner@greenmart.test` (password `password123`)
- Payment mode: **pay-at-pickup** (we turn on Stripe in Part 2)

If you ever want a clean slate:

```bash
pnpm db:reset
```

## Step 1.5 — Run the apps

```bash
pnpm dev
```

This boots three apps in parallel via Turborepo:

| App | URL | What it is |
|---|---|---|
| API | http://localhost:4000/v1/health | NestJS REST API |
| Storefront | http://greenmart.localhost:3000 | Customer-facing site |
| Admin | http://admin.localhost:3001 | Store staff dashboard |

> **About `*.localhost`:** Chrome, Firefox, Safari, and Edge all route any hostname ending in `.localhost` to 127.0.0.1 automatically — no `/etc/hosts` edits required. The storefront uses the subdomain to pick which tenant store to render.

Open http://localhost:4000/v1/health in a browser. You should see `{"ok":true,...}`. If you see a connection refused error, the API didn't start — check the terminal for errors.

## Step 1.6 — Run the smoke test

This proves the whole stack works end-to-end. Takes 90 seconds.

1. Open http://greenmart.localhost:3000 — the storefront loads with Green Mart's green branding and the home page.
2. Click into Produce → pick "Organic Hass Avocado" → click **Add to cart**. The cart count in the header increments.
3. Click the cart icon → click **Checkout**.
4. Pick a pickup slot, leave the pre-filled customer details, leave payment method as **Pay at pickup**, click **Place pickup order**.
5. You arrive on a confirmation page with an order number like `GREE-260516-7421` and a pickup window.
6. Open http://admin.localhost:3001 in a new tab. Sign in with `owner@greenmart.test` / `password123`.
7. The dashboard shows revenue today went up by the order amount, the order is in *Recent orders*, and any low-stock items are flagged.
8. Click the order → click **Mark picking** → **Mark packed** → **Mark ready** → **Mark delivered**.

If all eight steps work, the local stack is healthy. Time to add real third-party integrations.

---

# Part 2 — Third-party integrations

This part walks through each external service one at a time. After each integration the platform gains a new capability. You can do them in any order, but Stripe is the highest-leverage so start there.

## 2.1 — Stripe (payments + Stripe Connect)

This is the integration that unlocks online card payments. Without it the platform works in pay-at-pickup-only mode.

### Step 2.1.1 — Create a Stripe account

1. Go to https://dashboard.stripe.com/register and sign up. You can use a personal email — you won't need to enter bank details until you're ready to take real money.
2. After signup, you're in the dashboard with **Test mode** toggled on (you'll see "Test mode" in the top right). Stay in test mode for the whole local setup.

### Step 2.1.2 — Enable Stripe Connect

1. In the Stripe dashboard, click **Connect** in the left sidebar.
2. Click **Get started**. Choose **Platform or marketplace** when asked what you're building.
3. Fill in basic info about your platform — the values aren't critical for test mode, just put "GroceryOS" or your brand name.
4. Under **Connect** → **Settings**, set the **Default capabilities** to include **Card payments** and **Transfers**. This is what lets connected stores accept cards through your platform.

### Step 2.1.3 — Grab your API keys

1. Dashboard → **Developers** → **API keys**.
2. Copy the **Publishable key** (starts with `pk_test_`).
3. Click **Reveal test key** under Secret key and copy it (starts with `sk_test_`).
4. Paste both into your `.env`:

   ```bash
   STRIPE_SECRET_KEY=sk_test_51XXXXXXXXXXXX
   STRIPE_PUBLISHABLE_KEY=pk_test_51XXXXXXXXXXXX
   ```

### Step 2.1.4 — Start webhook forwarding

Stripe sends events to your API via webhooks (payment succeeded, account updated, etc.). In production you'd register a public endpoint with Stripe; locally we use the Stripe CLI to forward.

In a **second terminal** (leave `pnpm dev` running in the first):

```bash
stripe login            # one-time browser auth
stripe listen --forward-to localhost:4000/v1/webhooks/stripe
```

The CLI prints something like:

```
> Ready! Your webhook signing secret is whsec_abc123def456...
```

Copy that `whsec_...` value into your `.env`:

```bash
STRIPE_WEBHOOK_SECRET=whsec_abc123def456...
```

**Keep the `stripe listen` terminal running** for the rest of your dev session — it's actively forwarding events.

### Step 2.1.5 — Restart the API

```bash
# Ctrl+C the original `pnpm dev` and start it again
pnpm dev
```

Watch the API logs. You should no longer see the "STRIPE_SECRET_KEY is not set" warning.

### Step 2.1.6 — Connect Stripe for the demo store

1. Open http://admin.localhost:3001 and sign in.
2. Go to **Settings**. You'll see the **Stripe Connect** card with "Not connected".
3. Click **Connect Stripe**. The platform creates an Express connected account for Green Mart and redirects you into Stripe's hosted onboarding.
4. Stripe shows you their onboarding form. In test mode, there's a **Use test data** link at the top right — click it. Stripe auto-fills everything (business info, bank account, identity, etc.) with valid test values.
5. Click through to the end. You're redirected back to your admin Settings page.
6. The Stripe Connect card now shows **Live** with `acct_...`. Both *Pay online with card* and *Pay at pickup* toggles are available. Turn on **Pay online with card**.

### Step 2.1.7 — Test the card payment flow

1. Open http://greenmart.localhost:3000 in a private/incognito window (so you get a fresh cart).
2. Add a product. Go to cart. Click checkout.
3. Pick a slot. Pick **Pay online with card**. Click **Continue to payment**.
4. The Stripe payment element loads. Enter the test card:

   - **Number:** `4242 4242 4242 4242`
   - **Expiry:** any future date (`12/30`)
   - **CVC:** any three digits (`123`)
   - **ZIP:** any (`12345`)
5. Click **Pay**. Stripe processes it.
6. You're redirected to the confirmation page. It shows **Processing your payment…** for ~1 second, then flips to **Thanks!** with a *Paid* badge.
7. Check the `stripe listen` terminal — you should see `payment_intent.succeeded` events being forwarded and your API receiving them with `200` responses.

### Other useful test cards

| Card | Behavior |
|---|---|
| `4242 4242 4242 4242` | Succeeds immediately |
| `4000 0025 0000 3155` | Requires 3D Secure (Stripe shows a popup; click *Authenticate*) |
| `4000 0000 0000 9995` | Declines with `insufficient_funds` |
| `4000 0000 0000 0002` | Declines with `card_declined` |

Full list at https://docs.stripe.com/testing.

### Step 2.1.8 — Application fee verification

The platform takes 2% of every online transaction. Verify it's working:

1. Open Stripe dashboard → **Payments** → click the recent successful payment.
2. Look at the right sidebar. There's a line for **Application fee** showing 2% going to the platform account.
3. The remainder is paid out to the connected account (Green Mart's test bank).

You can change the percentage by editing `STRIPE_PLATFORM_FEE_BPS` in `.env` (200 = 2%, 100 = 1%, 250 = 2.5%).

---

## 2.2 — Resend (transactional email)

Used for order confirmation emails, magic-link login, and (later) marketing campaigns. This integration is not yet wired into the platform code, but here's how to set up the account and grab credentials so you're ready.

### Step 2.2.1 — Create the Resend account

1. Sign up at https://resend.com/signup.
2. After verification, you land in the dashboard.

### Step 2.2.2 — Add a sending domain (or use the sandbox)

For **local dev**, you can skip this and use Resend's sandbox sender `onboarding@resend.dev`. Limit: 3,000 emails/month and they only deliver to your verified email address.

For **beta**, you want a real sending domain:

1. Resend dashboard → **Domains** → **Add domain**.
2. Enter the domain you'll send from (e.g. `groceryos.app`).
3. Resend gives you three DNS records to add (SPF, DKIM, and DMARC). Go to your DNS provider (Cloudflare in our setup) and add them.
4. Back in Resend, click **Verify**. Verification usually takes 5–15 minutes.

### Step 2.2.3 — Grab the API key

1. Resend dashboard → **API keys** → **Create API key**.
2. Name it `groceryos-prod` (or `groceryos-dev` for local).
3. Permission: **Sending access**.
4. Copy the key (starts with `re_`).
5. Paste into `.env`:

   ```bash
   RESEND_API_KEY=re_abc123...
   EMAIL_FROM="GroceryOS <no-reply@groceryos.app>"
   ```

   In local dev, use `EMAIL_FROM="GroceryOS <onboarding@resend.dev>"` until you've added a domain.

---

## 2.3 — Cloudflare R2 (object storage for product images)

R2 is Cloudflare's S3-compatible object storage. It has no egress fees, which makes it the right choice for image-heavy sites. Locally, you've been using MinIO, which speaks the same S3 protocol — so the same code works against both with only env-var changes.

### Step 2.3.1 — Create a Cloudflare account

Sign up at https://dash.cloudflare.com/sign-up.

### Step 2.3.2 — Enable R2

1. Cloudflare dashboard → **R2** in the left sidebar.
2. Click **Purchase R2**. Despite the name, the free tier covers 10 GB storage + 1M Class A operations + 10M Class B operations per month. You need to add a credit card but you won't be charged at beta scale.

### Step 2.3.3 — Create a bucket

1. R2 → **Create bucket**.
2. Name: `groceryos-media-prod` (or similar).
3. Location: **Automatic** is fine.
4. Click **Create**.

### Step 2.3.4 — Set up public access

By default R2 buckets are private. For product images you want public reads:

1. Click into the bucket → **Settings** tab.
2. Under **Public Access**, click **Connect Custom Domain**. Use a subdomain you control like `cdn.groceryos.app`. R2 will provision SSL automatically.
3. Add the CNAME record at Cloudflare DNS as instructed (one click if your domain is on Cloudflare).

### Step 2.3.5 — Create an API token

1. R2 → **Manage R2 API Tokens** (top right).
2. Click **Create API Token**.
3. Permission: **Object Read & Write**.
4. Specify bucket: `groceryos-media-prod`.
5. TTL: leave forever (rotate yearly).
6. Click **Create API Token**. You now see:
   - **Access Key ID** (looks like `abc123def456...`)
   - **Secret Access Key** (looks like `xyz789...`)
   - **Endpoint** (`https://<account-id>.r2.cloudflarestorage.com`)

Capture all three — Cloudflare only shows the secret once.

### Step 2.3.6 — Paste into prod env

You'll use these in Part 3 when deploying. They go in your Fly.io API app's secrets:

```bash
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_REGION=auto
S3_BUCKET=groceryos-media-prod
S3_ACCESS_KEY=<your access key id>
S3_SECRET_KEY=<your secret access key>
MEDIA_PUBLIC_BASE_URL=https://cdn.groceryos.app
```

---

## 2.4 — Neon (managed PostgreSQL)

### Step 2.4.1 — Create a Neon project

1. Sign up at https://console.neon.tech/sign_up.
2. After signup, you're prompted to create your first project.
3. **Project name:** `groceryos-prod`.
4. **PostgreSQL version:** 15.
5. **Cloud provider:** AWS.
6. **Region:** pick the region closest to your Fly.io app (we'll deploy Fly in `iad` / Washington DC for the US — choose `us-east-2` (Ohio) or `us-east-1` for Neon).
7. Click **Create project**.

### Step 2.4.2 — Enable required extensions

The schema needs `pgcrypto`, `postgis`, and `pg_trgm`.

1. Neon dashboard → click your project → **SQL Editor**.
2. Run:

   ```sql
   CREATE EXTENSION IF NOT EXISTS pgcrypto;
   CREATE EXTENSION IF NOT EXISTS postgis;
   CREATE EXTENSION IF NOT EXISTS pg_trgm;
   ```

> **Note:** Neon supports PostGIS out of the box. If you ever switch to a Postgres host that doesn't, the delivery-zone polygon features will need a different geo strategy.

### Step 2.4.3 — Capture the connection string

1. Neon → **Connection Details** (right side of dashboard).
2. Click **Pooled connection** for the URL you'll use in the API runtime. Copy it. It looks like:
   ```
   postgresql://user:password@ep-cool-cloud-12345.pooler.us-east-2.aws.neon.tech/groceryos?sslmode=require
   ```
3. Click **Direct connection** for the URL Prisma uses to run migrations. Copy that one too. It looks similar but without `.pooler.`.

Save both — you'll set them as Fly secrets in Part 3:

```bash
DATABASE_URL=<pooled connection url>
DIRECT_DATABASE_URL=<direct connection url>
```

### Step 2.4.4 — Branching (optional but recommended)

Neon has DB branches like Git. For your beta:

1. Create a branch called `preview` off main. Use its connection string for the Vercel preview deployments so PRs get isolated data.
2. Use main for production.

---

## 2.5 — Upstash (managed Redis)

Used for caching, the BullMQ job queue, and (later) rate limiting.

### Step 2.5.1 — Create the Redis database

1. Sign up at https://console.upstash.com/login.
2. Click **Create Database**.
3. **Name:** `groceryos-prod`.
4. **Type:** Regional (cheaper than Global for beta).
5. **Region:** same region as your Fly app (e.g. `us-east-1`).
6. **TLS:** Enabled.
7. **Eviction:** allkeys-lru (for cache safety).
8. Click **Create**.

### Step 2.5.2 — Capture the URL

1. Click into the database → **Details** tab.
2. Copy the **Redis URL** (starts with `rediss://`).

```bash
REDIS_URL=rediss://default:abc123@us1-witty-rat-12345.upstash.io:31234
```

---

## 2.6 — Meilisearch Cloud (managed search)

Powers the storefront search bar.

### Step 2.6.1 — Create the project

1. Sign up at https://cloud.meilisearch.com.
2. Create a new project. Name: `groceryos-prod`.
3. Plan: **Build** (free, sufficient for beta).
4. Region: closest to your Fly app.

### Step 2.6.2 — Capture credentials

1. Project dashboard → **Settings** → **API keys**.
2. Copy the **Host URL** (e.g. `https://ms-abc123.meilisearch.io`).
3. Copy the **Default Search API Key** (used by the storefront, read-only).
4. Copy the **Default Admin API Key** (used by the API to index, write-capable).

```bash
MEILISEARCH_URL=https://ms-abc123.meilisearch.io
MEILISEARCH_API_KEY=<admin key>
MEILISEARCH_SEARCH_KEY=<search key>
```

---

## 2.7 — GitHub (source + CI)

If you don't already have your code in GitHub:

```bash
gh repo create groceryos-platform --private --source=. --remote=origin --push
```

(Requires `gh` CLI: https://cli.github.com.)

Or via the web UI: create an empty private repo, then:

```bash
git remote add origin git@github.com:<you>/groceryos-platform.git
git branch -M main
git push -u origin main
```

A starter GitHub Actions CI workflow lives at `.github/workflows/ci.yml` (lint + typecheck + test on every PR) — add one when you're ready, it's not required to deploy.

---

# Part 3 — Beta release deployment

Now we ship to production. The architecture:

```
Customers ──→ Vercel (Storefront)  ───┐
                                       │
Store staff ──→ Vercel (Admin)  ───────┼──→ Fly.io (API + workers)
                                       │         │
Stripe webhooks ──→ Fly.io (API) ──────┘         ├──→ Neon Postgres
                                                 ├──→ Upstash Redis
                                                 ├──→ Meilisearch Cloud
                                                 └──→ Cloudflare R2
```

## Step 3.1 — Deploy the API to Fly.io

### 3.1.1 — Authenticate

```bash
flyctl auth signup       # or `flyctl auth login` if you already have an account
```

### 3.1.2 — Initialize the Fly app

From the repo root:

```bash
flyctl launch --name groceryos-api \
  --dockerfile infra/docker/Dockerfile.api \
  --region iad \
  --no-deploy
```

This generates `fly.toml` in your repo. Open it and adjust:

```toml
app = 'groceryos-api'
primary_region = 'iad'

[build]
  dockerfile = 'infra/docker/Dockerfile.api'

[http_service]
  internal_port = 4000
  force_https = true
  auto_stop_machines = 'off'
  auto_start_machines = true
  min_machines_running = 1

[[vm]]
  size = 'shared-cpu-1x'
  memory = '512mb'
```

### 3.1.3 — Set every API secret

```bash
flyctl secrets set \
  NODE_ENV=production \
  DATABASE_URL='postgresql://...pooler.../groceryos?sslmode=require' \
  DIRECT_DATABASE_URL='postgresql://.../groceryos?sslmode=require' \
  REDIS_URL='rediss://default:...@upstash.io:6379' \
  MEILISEARCH_URL='https://ms-abc.meilisearch.io' \
  MEILISEARCH_API_KEY='<admin key>' \
  JWT_SECRET='<generate a 32+ char random string>' \
  JWT_ACCESS_TTL='15m' \
  JWT_REFRESH_TTL='30d' \
  STRIPE_SECRET_KEY='sk_live_or_sk_test_...' \
  STRIPE_PUBLISHABLE_KEY='pk_live_or_pk_test_...' \
  STRIPE_WEBHOOK_SECRET='whsec_...(set after step 3.4)' \
  STRIPE_PLATFORM_FEE_BPS='200' \
  S3_ENDPOINT='https://<acct>.r2.cloudflarestorage.com' \
  S3_REGION='auto' \
  S3_BUCKET='groceryos-media-prod' \
  S3_ACCESS_KEY='<r2 access key>' \
  S3_SECRET_KEY='<r2 secret>' \
  MEDIA_PUBLIC_BASE_URL='https://cdn.groceryos.app' \
  RESEND_API_KEY='re_...' \
  EMAIL_FROM='GroceryOS <no-reply@groceryos.app>' \
  CORS_ALLOWED_ORIGINS='https://storefront.groceryos.app,https://admin.groceryos.app,https://groceryos.app' \
  --app groceryos-api
```

Generate `JWT_SECRET` with:

```bash
openssl rand -base64 48
```

### 3.1.4 — Deploy

```bash
flyctl deploy
```

First deploy takes ~5 minutes (build + push + boot). Subsequent deploys are 1–2 minutes.

### 3.1.5 — Run migrations against production

```bash
# Locally, with prod DATABASE_URL exported:
DATABASE_URL='postgresql://...pooler.../groceryos?sslmode=require' \
DIRECT_DATABASE_URL='postgresql://...direct.../groceryos?sslmode=require' \
pnpm db:migrate
```

You can also wire migrations into the Fly release process so they run automatically before each deploy — add to `fly.toml`:

```toml
[deploy]
  release_command = "pnpm --filter @groceryos/db prisma migrate deploy"
```

### 3.1.6 — Health check

```bash
curl https://groceryos-api.fly.dev/v1/health
```

You should get `{"ok":true,...}`. If you don't, run `flyctl logs` and look for errors — most commonly a missing or wrong env var.

## Step 3.2 — Deploy the storefront to Vercel

### 3.2.1 — Import the project

1. Go to https://vercel.com/new and click **Add New** → **Project**.
2. Import your GitHub repo.
3. **Framework preset:** Next.js (auto-detected).
4. **Root directory:** `apps/storefront`. Click **Edit** next to root directory and select it.
5. **Build command:** leave as default (`next build`).
6. **Install command:** `pnpm install --frozen-lockfile` (Vercel detects pnpm automatically if `pnpm-lock.yaml` is present).
7. **Output directory:** leave as default.

### 3.2.2 — Configure root-level pnpm (needed for monorepos)

In **Settings** → **General** → **Build & Development Settings**:
- **Install Command:** override to `pnpm install --frozen-lockfile --filter @groceryos/storefront...`
- **Build Command:** override to `pnpm --filter @groceryos/storefront build`

### 3.2.3 — Set environment variables

In **Settings** → **Environment Variables**, add (for Production):

| Name | Value |
|---|---|
| `API_URL` | `https://groceryos-api.fly.dev` |
| `NEXT_PUBLIC_PLATFORM_NAME` | `GroceryOS` |

> **Important:** This Vercel project only needs `API_URL` because the storefront server-component fetches and proxy route call the API. The Stripe publishable key comes back from the API in the order-creation response, not from Vercel env.

### 3.2.4 — Deploy

Click **Deploy**. First build takes ~3 minutes. You get a URL like `groceryos-storefront-abc.vercel.app`.

## Step 3.3 — Deploy the admin to Vercel

Repeat 3.2 with:
- **Root directory:** `apps/admin`
- **Install Command:** `pnpm install --frozen-lockfile --filter @groceryos/admin...`
- **Build Command:** `pnpm --filter @groceryos/admin build`
- Environment variables: same `API_URL`, plus:

  | Name | Value |
  |---|---|
  | `ADMIN_BASE_URL` | `https://admin.groceryos.app` |

## Step 3.4 — Register Stripe webhooks for production

The local `stripe listen` was only for dev. Production needs a real webhook endpoint:

1. Stripe dashboard → **Developers** → **Webhooks** → **Add endpoint**.
2. **Endpoint URL:** `https://groceryos-api.fly.dev/v1/webhooks/stripe`
3. **Listen to:** **Events on Connected accounts**. (Important — without this, payments on connected stores won't fire events to your endpoint.)
4. **Events to send:** click **Select events** and add:
   - `payment_intent.succeeded`
   - `payment_intent.payment_failed`
   - `payment_intent.canceled`
   - `account.updated`
5. Click **Add endpoint**.
6. On the endpoint detail page, click **Reveal** under *Signing secret*. Copy the value (`whsec_...`).
7. Update the Fly secret:

   ```bash
   flyctl secrets set STRIPE_WEBHOOK_SECRET='whsec_...' --app groceryos-api
   ```

   Fly automatically redeploys after a secret change.

## Step 3.5 — Custom domains

### 3.5.1 — Add your domain to Cloudflare

1. Cloudflare dashboard → **Add a Site**.
2. Enter `groceryos.app` (or whatever you own).
3. Choose the Free plan.
4. Update your domain registrar's nameservers to Cloudflare's.

### 3.5.2 — DNS records

In Cloudflare → DNS for `groceryos.app`, add:

| Type | Name | Target | Proxy |
|---|---|---|---|
| CNAME | `*` (wildcard for tenant subdomains) | `cname.vercel-dns.com` | DNS only |
| CNAME | `admin` | `cname.vercel-dns.com` | DNS only |
| CNAME | `api` | `groceryos-api.fly.dev` | DNS only |
| CNAME | `cdn` | (R2 custom domain target — Cloudflare sets this automatically) | Proxied |

### 3.5.3 — Attach domains to the Vercel projects

**Storefront project:**
1. Vercel → storefront project → **Settings** → **Domains** → **Add**.
2. Add `*.groceryos.app` (wildcard — this lets any tenant subdomain hit the storefront).
3. Add the apex `groceryos.app` too if you want it to route to the storefront (e.g. for a marketing page).

**Admin project:**
1. Vercel → admin project → **Settings** → **Domains** → **Add**.
2. Add `admin.groceryos.app`.

SSL is provisioned automatically by Vercel within a minute.

### 3.5.4 — API custom domain on Fly

```bash
flyctl certs add api.groceryos.app --app groceryos-api
```

This automatically obtains a Let's Encrypt cert. Verify:

```bash
flyctl certs show api.groceryos.app --app groceryos-api
```

Status should reach `Ready` within 1–2 minutes.

### 3.5.5 — Update env vars now that domains are live

**On Fly:**

```bash
flyctl secrets set \
  API_URL='https://api.groceryos.app' \
  CORS_ALLOWED_ORIGINS='https://groceryos.app,https://admin.groceryos.app,https://greenmart.groceryos.app' \
  --app groceryos-api
```

**On Vercel storefront:** update `API_URL` to `https://api.groceryos.app`.

**On Vercel admin:** update `API_URL` to `https://api.groceryos.app` and `ADMIN_BASE_URL` to `https://admin.groceryos.app`.

Redeploy both Vercel projects (Vercel does this automatically when you save env changes).

### 3.5.6 — Update Stripe webhook endpoint

Stripe dashboard → Webhooks → edit your endpoint → change URL to `https://api.groceryos.app/v1/webhooks/stripe`. The signing secret stays the same.

## Step 3.6 — Seed production with your first store

You have two options:

### Option A: Run the seed against prod (fast for beta)

```bash
DATABASE_URL='<prod-pooled-url>' \
DIRECT_DATABASE_URL='<prod-direct-url>' \
pnpm db:seed
```

This creates Green Mart and a `owner@greenmart.test` user. Good for testing the deployment. For a real store, use Option B.

### Option B: Create your first real store via SQL

For now (until the platform super-admin app is built), connect to the prod DB via Neon SQL Editor and insert:

```sql
INSERT INTO stores (id, slug, name, plan, status, timezone, currency, branding_json)
VALUES (
  gen_random_uuid(),
  'yourstore',
  'Your Store Name',
  'starter',
  'active',
  'America/New_York',
  'USD',
  '{}'::jsonb
);

-- Then add a domain
INSERT INTO store_domains (id, store_id, domain, is_primary, ssl_status)
SELECT gen_random_uuid(), id, 'yourstore.groceryos.app', true, 'active'
FROM stores WHERE slug = 'yourstore';

-- And an owner user (replace email, generate a real bcrypt hash separately)
INSERT INTO users (id, email, password_hash, email_verified_at, name)
VALUES (
  gen_random_uuid(),
  'owner@yourstore.com',
  '<bcrypt hash here>',
  now(),
  'Store Owner'
);

INSERT INTO store_memberships (user_id, store_id, role)
SELECT u.id, s.id, 'owner'
FROM users u, stores s
WHERE u.email = 'owner@yourstore.com' AND s.slug = 'yourstore';
```

Generate the bcrypt hash locally:

```bash
node -e "console.log(require('bcrypt').hashSync('yourpassword', 10))"
```

Then the owner can sign in at `https://admin.groceryos.app` and click *Connect Stripe* to onboard.

## Step 3.7 — Production smoke test

Mirror the local smoke test against prod:

1. `https://yourstore.groceryos.app` loads.
2. Add to cart → checkout → Pay at pickup → order confirmed.
3. `https://admin.groceryos.app` sign-in works, order appears.

For card payments specifically:

1. Owner connects Stripe via admin (Express onboarding).
2. After "Live" status, enable *Pay online with card*.
3. Place a test order with `4242 4242 4242 4242` (still test-mode for the platform).
4. Verify in Stripe dashboard: payment landed in the connected account, application fee accrued to the platform account.

When you're ready for real money: in Stripe dashboard, toggle **Test mode** off, activate your platform account (Stripe asks for ID + bank details), get **live** secret + publishable keys, update Fly secrets:

```bash
flyctl secrets set \
  STRIPE_SECRET_KEY='sk_live_...' \
  STRIPE_PUBLISHABLE_KEY='pk_live_...' \
  --app groceryos-api
```

You'll also need to create a **new** webhook endpoint in Stripe (live-mode endpoints are separate from test-mode ones) and update `STRIPE_WEBHOOK_SECRET` accordingly.

---

# Part 4 — Day-2 operations

## Logs

- **API:** `flyctl logs --app groceryos-api`
- **Storefront:** Vercel project → **Deployments** → latest → **Functions** tab
- **Admin:** same as storefront

## Database backups

Neon takes automatic snapshots every 24 hours on the free tier (7-day retention). Restore from the Neon dashboard. For longer retention, upgrade to the Pro plan ($19/mo, 30-day retention + point-in-time recovery).

For an extra layer of safety, set up a daily `pg_dump` to R2:

```bash
# Add as a GitHub Actions scheduled workflow or a Fly machine cron
pg_dump $DATABASE_URL | gzip > backup.sql.gz
aws s3 cp backup.sql.gz s3://groceryos-backups/$(date +%F).sql.gz \
  --endpoint-url=https://<acct>.r2.cloudflarestorage.com
```

## Stripe webhook health

Stripe dashboard → Webhooks → your endpoint → **Webhook attempts** tab shows the recent delivery history. Any failed deliveries are retried automatically for up to 3 days. If you see persistent failures, check Fly logs and confirm `STRIPE_WEBHOOK_SECRET` matches.

## Secret rotation

| Secret | Rotate every | How |
|---|---|---|
| `JWT_SECRET` | 90 days | Generate new with `openssl rand -base64 48`, set as Fly secret. Existing sessions invalidate. |
| Stripe keys | When compromised | Roll in Stripe dashboard → Developers → API keys → **Roll key** |
| R2 access key | Yearly | Recreate in Cloudflare R2 dashboard, update Fly secrets |
| Database password | Yearly | Neon dashboard → Reset password, update `DATABASE_URL` + `DIRECT_DATABASE_URL` |

## Error monitoring (recommended next addition)

Wire Sentry for both the API and the Next apps:

```bash
pnpm --filter @groceryos/api add @sentry/node
pnpm --filter @groceryos/storefront add @sentry/nextjs
pnpm --filter @groceryos/admin add @sentry/nextjs
```

Free tier covers 5k errors/month — more than enough for beta. Sign up at https://sentry.io.

---

# Part 5 — Expected costs at beta scale

Rough monthly cost for a beta with 3–5 stores, ~500 orders/month, ~10k storefront visits/month:

| Service | Tier | Monthly cost |
|---|---|---|
| Fly.io (API + worker) | shared-cpu-1x, 512MB, 1 machine | $5–10 |
| Vercel (Hobby) | 2 projects | $0 |
| Neon Postgres | Free | $0 (upgrade to Pro at $19 when you outgrow 0.5 GB) |
| Upstash Redis | Free | $0 |
| Meilisearch Cloud | Build (free) | $0 |
| Cloudflare R2 | Pay-as-you-go | ~$0.01 (10 GB free, no egress fees) |
| Cloudflare DNS | Free | $0 |
| Resend | Free | $0 (3k emails/mo) |
| Stripe Connect | Pay-per-transaction | 2.9% + 30¢ per online card charge |
| Domain registration | annual | ~$1/mo amortized |
| **Total** | | **$6–12/month + transaction fees** |

At 100+ orders/day, you'll outgrow several free tiers — budget ~$100/month at that scale.

---

# Part 6 — Troubleshooting

### "Cannot reach DB" / Prisma connection errors after deploy

The API on Fly cannot reach Neon. Almost always one of:

1. `DATABASE_URL` is missing `sslmode=require` → add it.
2. You set `DIRECT_DATABASE_URL` to a pooled URL → that breaks migrations. Use a direct (non-`.pooler.`) URL for `DIRECT_DATABASE_URL`.
3. Wrong region pairing — Fly in `iad` (US-East) trying to reach Neon in `eu-central-1` adds 100ms latency. Match regions.

### "Webhook signature verification failed"

`STRIPE_WEBHOOK_SECRET` doesn't match the endpoint that's sending events. Each environment has its own secret:

- Local `stripe listen` produces a different `whsec_...` than the test-mode Stripe dashboard endpoint.
- Test-mode endpoints have a different secret than live-mode endpoints.

In Stripe dashboard, click your endpoint → **Reveal** the signing secret → re-set the Fly secret.

### "Bucket not found" / images don't load

1. Check that R2 bucket name in `S3_BUCKET` matches what you created.
2. Make sure the bucket has Public Access enabled (custom domain attached).
3. Verify `MEDIA_PUBLIC_BASE_URL` is the public domain, not the S3 endpoint.

### Subdomain not resolving in production

1. Cloudflare DNS has a wildcard `*` CNAME pointing to `cname.vercel-dns.com`.
2. Vercel storefront project has `*.groceryos.app` in its domains.
3. Wait 1–2 minutes for SSL provisioning. Check `Vercel → Domains` for the green checkmark.

### "Stripe onboarding succeeded but charges_enabled is still false"

The Express account didn't capture all required info. Click **Continue onboarding** in admin Settings — it generates a new link that takes you back into Stripe to finish.

### Fly deploy fails on `prisma generate`

The Docker image needs OpenSSL. The provided `Dockerfile.api` uses `node:20-alpine` which is missing it by default. If you hit this, edit the Dockerfile:

```dockerfile
RUN apk add --no-cache openssl
```

before the `pnpm install` line.

### Vercel build fails on `@groceryos/*` import not found

The monorepo `pnpm install --filter` didn't include workspace dependencies. Override the Install Command in Vercel Settings to:

```
pnpm install --frozen-lockfile
```

(without the `--filter`). Vercel installs the full workspace then.

---

# Quick reference: environment variable matrix

| Variable | API (Fly) | Storefront (Vercel) | Admin (Vercel) |
|---|:---:|:---:|:---:|
| `DATABASE_URL` | ✓ | | |
| `DIRECT_DATABASE_URL` | ✓ | | |
| `REDIS_URL` | ✓ | | |
| `MEILISEARCH_URL` | ✓ | | |
| `MEILISEARCH_API_KEY` | ✓ | | |
| `JWT_SECRET` | ✓ | | |
| `STRIPE_SECRET_KEY` | ✓ | | |
| `STRIPE_PUBLISHABLE_KEY` | ✓ | | |
| `STRIPE_WEBHOOK_SECRET` | ✓ | | |
| `S3_*`, `MEDIA_PUBLIC_BASE_URL` | ✓ | | |
| `RESEND_API_KEY`, `EMAIL_FROM` | ✓ | | |
| `API_URL` | | ✓ | ✓ |
| `ADMIN_BASE_URL` | | | ✓ |
| `CORS_ALLOWED_ORIGINS` | ✓ | | |

That's everything. From a clean machine to a working beta: ~2 hours including account signups, ~30 minutes if you've done it before.
