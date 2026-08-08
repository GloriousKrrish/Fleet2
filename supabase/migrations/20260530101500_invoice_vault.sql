-- ==========================================================================
-- Enterprise Invoice Vault System
-- Created: 2026-05-30
-- Description: Isolated document vault table and storage bucket provisioning
-- ==========================================================================

-- 1. Create document_vault table
CREATE TABLE IF NOT EXISTS public.document_vault (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL,
  invoice_id UUID REFERENCES public.erp_invoices(id) ON DELETE SET NULL,
  document_name TEXT NOT NULL,
  document_type TEXT NOT NULL, -- 'INVOICE', 'TRIP_DOCUMENT', 'EXPENSE_DOCUMENT', 'OCR_DOCUMENT'
  storage_path TEXT NOT NULL,
  public_url TEXT NOT NULL,
  file_size BIGINT NOT NULL,
  file_extension TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'ACTIVE', -- 'ACTIVE', 'ARCHIVED'
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance optimization
CREATE INDEX IF NOT EXISTS doc_vault_tenant_idx ON public.document_vault(tenant_id);
CREATE INDEX IF NOT EXISTS doc_vault_user_idx ON public.document_vault(user_id);
CREATE INDEX IF NOT EXISTS doc_vault_invoice_idx ON public.document_vault(invoice_id);
CREATE INDEX IF NOT EXISTS doc_vault_type_idx ON public.document_vault(document_type);
CREATE INDEX IF NOT EXISTS doc_vault_status_idx ON public.document_vault(status);

-- Enable RLS
ALTER TABLE public.document_vault ENABLE ROW LEVEL SECURITY;

-- Tenant isolation RLS policy
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'document_vault'
      AND policyname = 'doc_vault_tenant_all'
  ) THEN
    CREATE POLICY doc_vault_tenant_all ON public.document_vault
      FOR ALL TO authenticated
      USING (tenant_id = public.current_tenant_id())
      WITH CHECK (tenant_id = public.current_tenant_id());
  END IF;
END $$;

-- 2. Setup storage bucket 'invoice-vault'
INSERT INTO storage.buckets (id, name, public)
VALUES ('invoice-vault', 'invoice-vault', false)
ON CONFLICT (id) DO NOTHING;

-- 3. Add storage policies for the 'invoice-vault' bucket
-- Allow select if owner is current user OR folder prefix matches current tenant ID
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename  = 'objects'
      AND policyname = 'invoice_vault_select_policy'
  ) THEN
    CREATE POLICY invoice_vault_select_policy ON storage.objects
      FOR SELECT TO authenticated
      USING (
        bucket_id = 'invoice-vault'
        AND (
          owner = auth.uid()
          OR (storage.foldername(name))[1] = (SELECT tenant_id::text FROM public.profiles WHERE id = auth.uid())
        )
      );
  END IF;
END $$;

-- Allow insert if folder prefix matches current tenant ID
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename  = 'objects'
      AND policyname = 'invoice_vault_insert_policy'
  ) THEN
    CREATE POLICY invoice_vault_insert_policy ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'invoice-vault'
        AND (storage.foldername(name))[1] = (SELECT tenant_id::text FROM public.profiles WHERE id = auth.uid())
      );
  END IF;
END $$;

-- Allow delete only if the user is the owner (creator) of the file
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename  = 'objects'
      AND policyname = 'invoice_vault_delete_policy'
  ) THEN
    CREATE POLICY invoice_vault_delete_policy ON storage.objects
      FOR DELETE TO authenticated
      USING (
        bucket_id = 'invoice-vault'
        AND owner = auth.uid()
      );
  END IF;
END $$;
