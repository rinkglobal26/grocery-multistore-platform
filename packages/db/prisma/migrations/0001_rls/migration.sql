-- =============================================================================
-- Row-Level Security
-- The DB-level guarantee that one tenant cannot see another tenant's rows.
--
-- The API sets `SET LOCAL app.current_store_id = '<uuid>'` on every
-- tenant-scoped transaction. Policies below filter rows by that setting.
--
-- A `bypass_rls` role exists for admin/migration use; the application user
-- (`groceryos`) does NOT have BYPASSRLS, so RLS is always enforced.
-- =============================================================================

-- Helper: extract current store id from session GUC, returns NULL if unset.
CREATE OR REPLACE FUNCTION current_store_id() RETURNS uuid
LANGUAGE plpgsql STABLE AS $$
DECLARE
  v text;
BEGIN
  v := current_setting('app.current_store_id', true);
  IF v IS NULL OR v = '' THEN
    RETURN NULL;
  END IF;
  RETURN v::uuid;
END
$$;

-- Apply RLS to all tenant-owned tables.
DO $$
DECLARE
  t text;
  tenant_tables text[] := ARRAY[
    'categories',
    'products',
    'product_variants',
    'inventory_levels',
    'inventory_adjustments',
    'customers',
    'addresses',
    'carts',
    'orders',
    'order_items',
    'delivery_zones',
    'delivery_slots',
    'drivers',
    'delivery_assignments',
    'pos_connections',
    'storefront_blocks',
    'store_domains',
    'store_modules',
    'store_memberships'
  ];
BEGIN
  FOREACH t IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);

    -- One unified policy: rows are visible iff store_id matches the GUC.
    -- order_items / cart_items / delivery_assignments don't have store_id
    -- directly; they're handled below with custom policies.
    IF t NOT IN ('order_items', 'cart_items', 'delivery_assignments') THEN
      EXECUTE format(
        'CREATE POLICY tenant_isolation ON %I
           USING (store_id = current_store_id())
           WITH CHECK (store_id = current_store_id())',
        t
      );
    END IF;
  END LOOP;
END $$;

-- cart_items: scope via parent cart
ALTER TABLE cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE cart_items FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON cart_items
  USING (
    EXISTS (
      SELECT 1 FROM carts c
      WHERE c.id = cart_items.cart_id AND c.store_id = current_store_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM carts c
      WHERE c.id = cart_items.cart_id AND c.store_id = current_store_id()
    )
  );

-- order_items: scope via parent order
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON order_items
  USING (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_items.order_id AND o.store_id = current_store_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_items.order_id AND o.store_id = current_store_id()
    )
  );

-- delivery_assignments: scope via parent order
ALTER TABLE delivery_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_assignments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON delivery_assignments
  USING (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = delivery_assignments.order_id AND o.store_id = current_store_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = delivery_assignments.order_id AND o.store_id = current_store_id()
    )
  );

-- Platform-level tables (stores, users) intentionally do NOT have RLS.
-- They are accessed only by the platform-admin and auth pathways, which
-- run outside the tenant context.

-- Geo columns (PostGIS) added separately for tables Prisma can't express.
ALTER TABLE addresses ADD COLUMN IF NOT EXISTS geo_point geography(Point, 4326);
ALTER TABLE delivery_zones ADD COLUMN IF NOT EXISTS polygon geography(Polygon, 4326);
CREATE INDEX IF NOT EXISTS addresses_geo_idx ON addresses USING gist (geo_point);
CREATE INDEX IF NOT EXISTS delivery_zones_polygon_idx ON delivery_zones USING gist (polygon);
