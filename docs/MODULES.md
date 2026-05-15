# Building a new GroceryOS module

Modules are the unit of optional, per-store functionality. Adding one is
five mechanical steps. The point of doing it the same way every time is
that turning a module on or off becomes a one-row change in
`store_modules`, not a code change.

## 1. Register the module
Add an entry to `packages/modules/src/index.ts`:

```ts
'subscriptions': {
  key: 'subscriptions',
  name: 'Subscriptions',
  summary: 'Weekly produce boxes and recurring staples.',
  category: 'sales',
  monthlyPriceCents: 2900,
  status: 'beta',
},
```

## 2. Add backend feature module
Create `apps/api/src/modules/subscriptions/`:

- `subscriptions.module.ts` — Nest `@Module({...})`
- `subscriptions.service.ts` — business logic, tenant-scoped via PrismaService.withTenant
- `subscriptions.controller.ts` — REST routes, decorated with `@RequiresModule('subscriptions')`

Any controller class or handler with `@RequiresModule('<key>')` returns
404 if the store hasn't enabled the module. The decorator lives in
`apps/api/src/common/tenant/requires-module.decorator.ts`.

## 3. Add data model
Add new Prisma models in `packages/db/prisma/schema.prisma` with
`storeId` and an index on `(storeId, ...)`. Add corresponding RLS
policies in a new migration under
`packages/db/prisma/migrations/NNNN_<feature>/migration.sql`.

## 4. Add admin UI
Create `apps/admin/src/app/modules/<key>/page.tsx`. Gate it by
checking the store's enabled modules — render an empty-state with
"Enable this module" if it's off.

## 5. Add storefront UI (if customer-facing)
Components in `apps/storefront/src/components/` that check
`isModuleEnabled(home.store.enabledModules, '<key>')` from
`@groceryos/modules` before rendering.

## Billing
When enabling a paid module from settings, the admin calls
`POST /v1/billing/modules/:key/enable` which attaches a Stripe
subscription item priced from `monthlyPriceCents`. Disabling cancels it
at period end.

## Testing
Every module ships with:
- `*.service.spec.ts` — unit tests for the service
- An integration test that hits the API with a tenant where the module
  is OFF, asserting 404, then ON, asserting 200.
