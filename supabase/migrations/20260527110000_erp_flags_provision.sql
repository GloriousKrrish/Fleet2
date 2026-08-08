-- ============================================================
-- ERP FEATURE FLAGS — Standalone Provision Migration
-- Purpose : Create erp_feature_flags table + seed all 7 modules
-- Safety  : CREATE TABLE IF NOT EXISTS — never drops, never overwrites
-- Idempotent: safe to re-run multiple times
-- Scope   : ONLY erp_feature_flags — no invoice tables touched
-- ============================================================

-- 1. Create table (skip if already exists)
CREATE TABLE IF NOT EXISTS public.erp_feature_flags (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID        NULL,
  feature_key TEXT        NOT NULL,
  module_name TEXT        NOT NULL,
  enabled     BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT erp_feature_flags_feature_key_key UNIQUE (feature_key)
);

-- 2. Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_erp_feature_key ON public.erp_feature_flags (feature_key);
CREATE INDEX IF NOT EXISTS idx_erp_tenant_id   ON public.erp_feature_flags (tenant_id);

-- 3. Enable Row Level Security
ALTER TABLE public.erp_feature_flags ENABLE ROW LEVEL SECURITY;

-- 4. Allow all authenticated users to read/write their own flags
--    (no tenant_id scoping on flags — they are global per deployment)
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'erp_feature_flags'
      AND policyname = 'erp_flags_auth_all'
  ) THEN
    EXECUTE $p$
      CREATE POLICY erp_flags_auth_all
        ON public.erp_feature_flags
        FOR ALL
        TO authenticated
        USING (true)
        WITH CHECK (true)
    $p$;
  END IF;
END $$;

-- 5. Seed default rows — all disabled out of the box
--    ON CONFLICT DO NOTHING = safe upsert, no duplicate rows
INSERT INTO public.erp_feature_flags (feature_key, module_name, enabled)
VALUES
  ('erp_vehicle_management', 'vehicles',  FALSE),
  ('erp_driver_management',  'drivers',   FALSE),
  ('erp_trip_management',    'trips',     FALSE),
  ('erp_expense_engine',     'expenses',  FALSE),
  ('erp_vendor_management',  'vendors',   FALSE),
  ('erp_audit_logs',         'audit_logs',FALSE),
  ('erp_notifications',      'alerts',    FALSE),
  ('vehicles',               'vehicles',  FALSE),
  ('drivers',                'drivers',   FALSE),
  ('trips',                  'trips',     FALSE),
  ('expenses',               'expenses',  FALSE),
  ('vendors',                'vendors',   FALSE),
  ('audit_logs',             'audit_logs',FALSE),
  ('alerts',                 'alerts',    FALSE)
ON CONFLICT (feature_key) DO NOTHING;

-- Done. erp_feature_flags is provisioned and ready for toggle mutations.
