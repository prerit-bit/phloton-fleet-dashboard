-- ============================================================================
-- Phloton Fleet Dashboard — one-off fix for auto-discovered unit numbers
-- (2026-12-11). Run once in the Supabase SQL Editor AFTER deploying the code
-- that numbers new nodes from their Anedya "unit-N" tag.
--
-- What went wrong: the first discovery run (2026-12-09) numbered the 8 new
-- Anedya nodes 30..37 in list order. One of them has no unit tag and has
-- never sent data (not a unit), took number 30, and pushed every real new
-- unit up by one (tag unit-36 showed as unit 37).
--
-- Fix: drop the discovered rows and everything keyed by their numbers.
-- All of it is < 3 days old and rebuilt by the next sync (5 min), which
-- re-registers units 30..36 from their tags and skips the untagged node.
-- Units seeded from NEXT_PUBLIC_NODES_ID (1..29) are not touched.
-- Aborts if any discovered unit was already assigned to a customer.
-- ============================================================================

DO $$
DECLARE
  nums INT[];
BEGIN
  SELECT array_agg(unit_number) INTO nums FROM units WHERE source = 'anedya';
  IF nums IS NULL THEN
    RAISE NOTICE 'No auto-discovered units; nothing to do.';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM device_owners WHERE unit_number = ANY (nums)) THEN
    RAISE EXCEPTION 'Units % include ones already assigned in device_owners; fix those by hand.', nums;
  END IF;

  IF to_regclass('public.unit_snapshots') IS NOT NULL THEN
    DELETE FROM unit_snapshots WHERE unit_number = ANY (nums); END IF;
  IF to_regclass('public.unit_health') IS NOT NULL THEN
    DELETE FROM unit_health WHERE unit_number = ANY (nums); END IF;
  IF to_regclass('public.unit_health_history') IS NOT NULL THEN
    DELETE FROM unit_health_history WHERE unit_number = ANY (nums); END IF;
  IF to_regclass('public.device_alerts') IS NOT NULL THEN
    DELETE FROM device_alerts WHERE unit_number = ANY (nums); END IF;
  IF to_regclass('public.alert_events') IS NOT NULL THEN
    DELETE FROM alert_events WHERE unit_number = ANY (nums); END IF;
  IF to_regclass('public.sensor_readings') IS NOT NULL THEN
    DELETE FROM sensor_readings WHERE unit_number = ANY (nums); END IF;

  DELETE FROM units WHERE source = 'anedya';
  RAISE NOTICE 'Removed discovered units %; next sync re-registers them by tag.', nums;
END $$;
