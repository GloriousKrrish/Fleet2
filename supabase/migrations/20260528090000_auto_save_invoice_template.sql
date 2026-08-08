-- ============================================================
-- SQL MIGRATION — AUTO-SAVE INVOICE TEMPLATE SYSTEM
-- Description: Creates the user_invoice_templates table, enabling
-- automatic storage and retrieval of reusable company billing details.
-- ============================================================

-- 1. Create table (if not exists)
CREATE TABLE IF NOT EXISTS public.user_invoice_templates (
  user_id           UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  company_name      TEXT,
  company_address   TEXT,
  contact_info      TEXT,
  custom_billing_email TEXT,
  gstin             TEXT,
  pan               TEXT,
  license_no        TEXT,
  bank_account_name TEXT,
  account_ifsc      TEXT,
  upi_id_node       TEXT,
  logo_url          TEXT,
  stamp_url         TEXT,
  signature_url     TEXT,
  watermark_url     TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Trigger for updated_at field
CREATE OR REPLACE FUNCTION public.fn_update_user_invoice_templates_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_user_invoice_templates_updated_at ON public.user_invoice_templates;

CREATE TRIGGER trg_update_user_invoice_templates_updated_at
BEFORE UPDATE ON public.user_invoice_templates
FOR EACH ROW EXECUTE FUNCTION public.fn_update_user_invoice_templates_updated_at();

-- 3. Enable RLS
ALTER TABLE public.user_invoice_templates ENABLE ROW LEVEL SECURITY;

-- 4. Create granular RLS policies for own-user access
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'user_invoice_templates'
      AND policyname = 'user_invoice_templates_select'
  ) THEN
    CREATE POLICY user_invoice_templates_select
      ON public.user_invoice_templates
      FOR SELECT
      TO authenticated
      USING (auth.uid() = user_id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'user_invoice_templates'
      AND policyname = 'user_invoice_templates_insert'
  ) THEN
    CREATE POLICY user_invoice_templates_insert
      ON public.user_invoice_templates
      FOR INSERT
      TO authenticated
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'user_invoice_templates'
      AND policyname = 'user_invoice_templates_update'
  ) THEN
    CREATE POLICY user_invoice_templates_update
      ON public.user_invoice_templates
      FOR UPDATE
      TO authenticated
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;
-- Sync Trigger: 1
