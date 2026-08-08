-- ============================================================
-- ERP SAFE INIT — Definitive Migration
-- ONLY creates if table does not exist. NEVER drops. NEVER overwrites.
-- Matches exact user-specified schema.
-- Idempotent: safe to re-run at any time.
-- Does NOT touch: profiles, trips, invoices, branding tables.
-- ============================================================

-- ─── erp_feature_flags ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.erp_feature_flags (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID        NULL,
  feature_key TEXT        NOT NULL UNIQUE,
  module_name TEXT        NOT NULL,
  enabled     BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_erp_feature_key ON public.erp_feature_flags(feature_key);
CREATE INDEX IF NOT EXISTS idx_erp_tenant      ON public.erp_feature_flags(tenant_id);

ALTER TABLE public.erp_feature_flags ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'erp_feature_flags'
    AND policyname = 'erp_flags_auth_all'
  ) THEN
    EXECUTE $p$
      CREATE POLICY erp_flags_auth_all ON public.erp_feature_flags
        FOR ALL TO authenticated USING (true) WITH CHECK (true)
    $p$;
  END IF;
END $$;

-- ─── PART B: Idempotent seed — upsert defaults, no duplicates ─
INSERT INTO public.erp_feature_flags (feature_key, module_name, enabled)
VALUES
  ('erp_vehicle_management', 'vehicles',  FALSE),
  ('erp_driver_management',  'drivers',   FALSE),
  ('erp_trip_management',    'trips',     FALSE),
  ('erp_expense_engine',     'expenses',  FALSE),
  ('erp_vendor_management',  'vendors',   FALSE),
  ('erp_audit_logs',         'audit_logs',FALSE),
  ('erp_notifications',      'alerts',    FALSE)
ON CONFLICT (feature_key) DO NOTHING;

-- ─── erp_vehicles ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.erp_vehicles (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           UUID        NOT NULL,
  vehicle_id          TEXT        NOT NULL,
  registration_number TEXT        NOT NULL,
  vehicle_type        TEXT        NOT NULL DEFAULT '',
  capacity_tons       NUMERIC     NOT NULL DEFAULT 0,
  owner_type          TEXT        NOT NULL DEFAULT 'OWNED',
  insurance_status    TEXT        NOT NULL DEFAULT 'VALID',
  insurance_expiry    DATE,
  permit_status       TEXT        NOT NULL DEFAULT 'VALID',
  permit_expiry       DATE,
  fitness_expiry      DATE,
  status              TEXT        NOT NULL DEFAULT 'ACTIVE',
  notes               TEXT,
  deleted_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_erp_vehicles_tenant ON public.erp_vehicles(tenant_id);
ALTER TABLE public.erp_vehicles ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='erp_vehicles' AND policyname='erp_vehicles_rls') THEN
    EXECUTE $p$ CREATE POLICY erp_vehicles_rls ON public.erp_vehicles FOR ALL TO authenticated
      USING (tenant_id = public.current_tenant_id()) WITH CHECK (tenant_id = public.current_tenant_id()) $p$;
  END IF;
END $$;

-- ─── erp_drivers ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.erp_drivers (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         UUID        NOT NULL,
  driver_id         TEXT        NOT NULL,
  full_name         TEXT        NOT NULL,
  license_number    TEXT        NOT NULL,
  license_expiry    DATE,
  phone             TEXT,
  emergency_contact TEXT,
  address           TEXT,
  advance_balance   NUMERIC     NOT NULL DEFAULT 0,
  status            TEXT        NOT NULL DEFAULT 'ACTIVE',
  notes             TEXT,
  deleted_at        TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_erp_drivers_tenant ON public.erp_drivers(tenant_id);
ALTER TABLE public.erp_drivers ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='erp_drivers' AND policyname='erp_drivers_rls') THEN
    EXECUTE $p$ CREATE POLICY erp_drivers_rls ON public.erp_drivers FOR ALL TO authenticated
      USING (tenant_id = public.current_tenant_id()) WITH CHECK (tenant_id = public.current_tenant_id()) $p$;
  END IF;
END $$;

-- ─── erp_trips ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.erp_trips (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      UUID        NOT NULL,
  trip_ref       TEXT        NOT NULL,
  vehicle_id     UUID,
  driver_id      UUID,
  source         TEXT        NOT NULL,
  destination    TEXT        NOT NULL,
  customer       TEXT        NOT NULL DEFAULT '',
  start_date     DATE,
  end_date       DATE,
  distance_km    NUMERIC     DEFAULT 0,
  estimated_cost NUMERIC     DEFAULT 0,
  actual_cost    NUMERIC     DEFAULT 0,
  status         TEXT        NOT NULL DEFAULT 'PLANNED',
  notes          TEXT,
  deleted_at     TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_erp_trips_tenant ON public.erp_trips(tenant_id);
ALTER TABLE public.erp_trips ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='erp_trips' AND policyname='erp_trips_rls') THEN
    EXECUTE $p$ CREATE POLICY erp_trips_rls ON public.erp_trips FOR ALL TO authenticated
      USING (tenant_id = public.current_tenant_id()) WITH CHECK (tenant_id = public.current_tenant_id()) $p$;
  END IF;
END $$;

-- ─── erp_vendors ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.erp_vendors (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID        NOT NULL,
  vendor_name   TEXT        NOT NULL,
  vendor_type   TEXT        NOT NULL,
  contact_name  TEXT,
  phone         TEXT,
  email         TEXT,
  address       TEXT,
  rating        NUMERIC     DEFAULT 3,
  total_spend   NUMERIC     NOT NULL DEFAULT 0,
  invoice_count INT         NOT NULL DEFAULT 0,
  notes         TEXT,
  deleted_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_erp_vendors_tenant ON public.erp_vendors(tenant_id);
ALTER TABLE public.erp_vendors ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='erp_vendors' AND policyname='erp_vendors_rls') THEN
    EXECUTE $p$ CREATE POLICY erp_vendors_rls ON public.erp_vendors FOR ALL TO authenticated
      USING (tenant_id = public.current_tenant_id()) WITH CHECK (tenant_id = public.current_tenant_id()) $p$;
  END IF;
END $$;

-- ─── erp_expenses ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.erp_expenses (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID        NOT NULL,
  erp_trip_id     UUID,
  vehicle_id      UUID,
  vendor_id       UUID,
  category        TEXT        NOT NULL,
  amount          NUMERIC     NOT NULL DEFAULT 0,
  description     TEXT,
  expense_date    DATE        NOT NULL DEFAULT CURRENT_DATE,
  approval_status TEXT        NOT NULL DEFAULT 'PENDING',
  approved_by     UUID,
  notes           TEXT,
  deleted_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_erp_expenses_tenant ON public.erp_expenses(tenant_id);
ALTER TABLE public.erp_expenses ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='erp_expenses' AND policyname='erp_expenses_rls') THEN
    EXECUTE $p$ CREATE POLICY erp_expenses_rls ON public.erp_expenses FOR ALL TO authenticated
      USING (tenant_id = public.current_tenant_id()) WITH CHECK (tenant_id = public.current_tenant_id()) $p$;
  END IF;
END $$;

-- ─── erp_audit_logs ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.erp_audit_logs (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID        NOT NULL,
  user_id     UUID,
  action      TEXT        NOT NULL,
  entity_type TEXT        NOT NULL,
  entity_id   TEXT,
  old_value   JSONB,
  new_value   JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_erp_audit_tenant ON public.erp_audit_logs(tenant_id, created_at DESC);
ALTER TABLE public.erp_audit_logs ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='erp_audit_logs' AND policyname='erp_audit_select') THEN
    EXECUTE $p$ CREATE POLICY erp_audit_select ON public.erp_audit_logs FOR SELECT TO authenticated USING (tenant_id = public.current_tenant_id()) $p$;
    EXECUTE $p$ CREATE POLICY erp_audit_insert ON public.erp_audit_logs FOR INSERT TO authenticated WITH CHECK (tenant_id = public.current_tenant_id()) $p$;
    EXECUTE $p$ CREATE POLICY erp_audit_no_upd ON public.erp_audit_logs FOR UPDATE TO authenticated USING (false) $p$;
    EXECUTE $p$ CREATE POLICY erp_audit_no_del ON public.erp_audit_logs FOR DELETE TO authenticated USING (false) $p$;
  END IF;
END $$;

-- ─── erp_notifications ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.erp_notifications (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID        NOT NULL,
  user_id     UUID,
  type        TEXT        NOT NULL,
  title       TEXT        NOT NULL,
  message     TEXT        NOT NULL DEFAULT '',
  entity_type TEXT,
  entity_id   TEXT,
  is_read     BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_erp_notif_tenant ON public.erp_notifications(tenant_id, is_read, created_at DESC);
ALTER TABLE public.erp_notifications ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='erp_notifications' AND policyname='erp_notif_rls') THEN
    EXECUTE $p$ CREATE POLICY erp_notif_rls ON public.erp_notifications FOR ALL TO authenticated
      USING (tenant_id = public.current_tenant_id()) WITH CHECK (tenant_id = public.current_tenant_id()) $p$;
  END IF;
END $$;
