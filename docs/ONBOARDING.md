# Onboarding a new grocery store to GroceryOS

This is the operator playbook for the platform super-admin. The full
flow becomes a guided wizard in `apps/platform` (planned), but every step
is exposed as an API today so it can be scripted.

## 1. Create the store record
`POST /v1/platform/stores` (admin auth required)
```json
{
  "slug": "freshbasket",
  "name": "Fresh Basket",
  "plan": "starter",
  "timezone": "America/Los_Angeles",
  "currency": "USD"
}
```
A `Store` row is created with `status = trial` and a default subdomain
`freshbasket.groceryos.app` registered in `store_domains`.

## 2. Invite the owner
`POST /v1/platform/stores/:storeId/memberships`
```json
{ "email": "owner@freshbasket.com", "role": "owner" }
```
The owner receives a magic-link email to set their password.

## 3. Apply branding
The owner uploads logo + picks colors in the admin (`/settings/branding`).
Behind the scenes this PATCHes `stores.brandingJson`.

## 4. Connect Stripe Connect
Admin clicks "Connect Stripe" → standard Stripe Connect onboarding flow →
on return, the platform stores `stripeAccountId` and verifies KYC.

## 5. Import catalog
Either:
- CSV upload in admin → bulk import
- Enable Inventory & POS Sync module + connect Square/Clover → catalog
  flows in automatically and stays in sync.

## 6. Configure fulfillment
Pick which of pickup / delivery / curbside are offered. Draw delivery
zones on the map. Set pickup slot capacity.

## 7. Edit storefront
Reorder home page blocks, swap hero, write seasonal copy. Hit publish.

## 8. Go live
Flip status from `trial` → `active`. Custom domain can be added on the
Growth plan or above.

A new store typically goes from row 0 to public storefront in under an hour
once their catalog source is ready.
