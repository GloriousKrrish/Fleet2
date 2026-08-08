-- ============================================================
-- SQL MIGRATION — ERP INVOICES AND STORAGE POLICY ENGINE
-- Description: Creates erp_invoices table with JSONB fields for
-- locked/editable invoice data, configures RLS policy,
-- and provisions the branding bucket with robust authenticated permissions.
--
-- SCHEMA MUST MATCH invoice-store.ts in the frontend application.
-- ============================================================

-- 1. Drop legacy table if schema is wrong (columns mismatch)
-- Safety: only drop if old schema columns exist
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'erp_invoices'
      AND column_name = 'invoice_no'  -- old schema marker
  ) THEN
    DROP TABLE IF EXISTS public.erp_invoices CASCADE;
    RAISE NOTICE 'Dropped old erp_invoices table with mismatched schema.';
  END IF;
END $$;

-- 2. Create erp_invoices table matching invoice-store.ts expectations
CREATE TABLE IF NOT EXISTS public.erp_invoices (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        UUID        NOT NULL,
  created_by       UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  trip_id          UUID        NOT NULL,
  invoice_number   TEXT        NOT NULL,
  version          INT         NOT NULL DEFAULT 1,
  locked_fields    JSONB       NOT NULL DEFAULT '{}'::jsonb,
  editable_fields  JSONB       NOT NULL DEFAULT '{}'::jsonb,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_edited_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Indexes for performance
CREATE INDEX IF NOT EXISTS idx_erp_invoices_trip ON public.erp_invoices(trip_id);
CREATE INDEX IF NOT EXISTS idx_erp_invoices_created_by ON public.erp_invoices(created_by);
CREATE INDEX IF NOT EXISTS idx_erp_invoices_tenant ON public.erp_invoices(tenant_id);

-- 4. Trigger for last_edited_at field
CREATE OR REPLACE FUNCTION public.fn_update_erp_invoices_last_edited_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.last_edited_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_erp_invoices_last_edited_at ON public.erp_invoices;

CREATE TRIGGER trg_update_erp_invoices_last_edited_at
BEFORE UPDATE ON public.erp_invoices
FOR EACH ROW EXECUTE FUNCTION public.fn_update_erp_invoices_last_edited_at();

-- 5. Enable RLS
ALTER TABLE public.erp_invoices ENABLE ROW LEVEL SECURITY;

-- 6. RLS Policies (Read/Write isolated to own created invoices)
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'erp_invoices'
      AND policyname = 'erp_invoices_select_own'
  ) THEN
    CREATE POLICY erp_invoices_select_own ON public.erp_invoices
      FOR SELECT TO authenticated USING (auth.uid() = created_by);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'erp_invoices'
      AND policyname = 'erp_invoices_insert_own'
  ) THEN
    CREATE POLICY erp_invoices_insert_own ON public.erp_invoices
      FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'erp_invoices'
      AND policyname = 'erp_invoices_update_own'
  ) THEN
    CREATE POLICY erp_invoices_update_own ON public.erp_invoices
      FOR UPDATE TO authenticated USING (auth.uid() = created_by) WITH CHECK (auth.uid() = created_by);
  END IF;
END $$;

-- 7. Setup storage bucket 'branding'
INSERT INTO storage.buckets (id, name, public)
VALUES ('branding', 'branding', true)
ON CONFLICT (id) DO NOTHING;

-- 8. Add storage policies for the 'branding' bucket
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename  = 'objects'
      AND policyname = 'branding_select_public'
  ) THEN
    CREATE POLICY branding_select_public ON storage.objects
      FOR SELECT TO public USING (bucket_id = 'branding');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename  = 'objects'
      AND policyname = 'branding_insert_auth'
  ) THEN
    CREATE POLICY branding_insert_auth ON storage.objects
      FOR INSERT TO authenticated WITH CHECK (bucket_id = 'branding');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename  = 'objects'
      AND policyname = 'branding_delete_auth'
  ) THEN
    CREATE POLICY branding_delete_auth ON storage.objects
      FOR DELETE TO authenticated USING (bucket_id = 'branding');
  END IF;
END $$;
