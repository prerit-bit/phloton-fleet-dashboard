-- ============================================================================
-- Phloton Fleet Dashboard — Unit registry (auto-discovered from Anedya)
--
-- Run in the Supabase SQL Editor AFTER supabase-auth-schema.sql.
-- Additive and idempotent.
--
-- Replaces the static NEXT_PUBLIC_NODES_ID secret as the list of units.
-- The full sync job (npm run sync, every 5 min) calls Anedya /node/list,
-- upserts every node here and assigns a unit_number to new ones: taken from
-- the node name ("... 23") or its Anedya tag key ("unit-30", "unit13").
-- Nodes with neither are not units and are skipped (logged by the sync). Sync,
-- snapshots and the daily health job all read this table; the env secret
-- is only a seed / fallback.
--
-- New units have no device_owners row, so customers never see them
-- (owns_unit() is false). Admins see them on the dashboard's
-- "Unassigned units" panel until someone adds a device_owners row.
-- ============================================================================

CREATE TABLE IF NOT EXISTS units (
  unit_number       INT PRIMARY KEY,
  node_id           TEXT NOT NULL UNIQUE,
  node_name         TEXT,
  node_description  TEXT,
  tags              JSONB NOT NULL DEFAULT '[]'::jsonb,
  anedya_created_at TIMESTAMPTZ,
  -- 'anedya' = seen in /node/list; 'env' = seeded from NEXT_PUBLIC_NODES_ID
  source            TEXT NOT NULL DEFAULT 'anedya',
  -- false once the node disappears from Anedya (deleted) — jobs skip it,
  -- history (snapshots, health, ownership) is kept.
  active            BOOLEAN NOT NULL DEFAULT TRUE,
  first_seen_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_units_active ON units (active);

ALTER TABLE units ENABLE ROW LEVEL SECURITY;

-- Readers see only units they own (admins: all). Writes = service_role only.
DROP POLICY IF EXISTS "owned units read" ON units;
CREATE POLICY "owned units read" ON units
  FOR SELECT TO authenticated
  USING (public.owns_unit(unit_number));

-- Admin-only: active units nobody owns yet. security_invoker makes the view
-- run under the caller's RLS, and the is_admin() guard returns nothing to
-- customers even though they could never see these rows anyway.
CREATE OR REPLACE VIEW unassigned_units
WITH (security_invoker = on) AS
SELECT u.unit_number, u.node_id, u.node_name, u.node_description, u.tags,
       u.anedya_created_at, u.first_seen_at, u.last_seen_at
FROM units u
WHERE u.active
  AND public.is_admin()
  AND NOT EXISTS (
    SELECT 1 FROM device_owners o WHERE o.unit_number = u.unit_number
  )
ORDER BY u.first_seen_at DESC;

GRANT SELECT ON unassigned_units TO authenticated;
