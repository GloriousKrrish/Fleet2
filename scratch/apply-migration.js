// Apply the corrected erp_invoices migration via Supabase SQL RPC
// This uses the Management API to execute raw SQL

const SUPABASE_URL = "https://uqrahukjxbugcokxmkfm.supabase.co";
const SUPABASE_KEY = "sb_publishable_V7BcTpYua9y7w5nLkhROzQ_84P4v74S";

async function applyMigration() {
  console.log("=== Applying erp_invoices Migration via REST SQL ===\n");

  // The SQL to create the table
  const sql = `
    -- Create erp_invoices table matching invoice-store.ts expectations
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

    -- Indexes
    CREATE INDEX IF NOT EXISTS idx_erp_invoices_trip ON public.erp_invoices(trip_id);
    CREATE INDEX IF NOT EXISTS idx_erp_invoices_created_by ON public.erp_invoices(created_by);
    CREATE INDEX IF NOT EXISTS idx_erp_invoices_tenant ON public.erp_invoices(tenant_id);

    -- Enable RLS
    ALTER TABLE public.erp_invoices ENABLE ROW LEVEL SECURITY;

    -- RLS Policies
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

    -- Trigger for auto-updating last_edited_at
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

    -- Storage bucket
    INSERT INTO storage.buckets (id, name, public)
    VALUES ('branding', 'branding', true)
    ON CONFLICT (id) DO NOTHING;
  `;

  // Try using the Supabase REST SQL endpoint (requires service_role key)
  // With anon key, we'll try the rpc approach
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ name: "exec_sql", args: { sql } }),
  });

  if (!response.ok) {
    const text = await response.text();
    console.log("RPC approach failed (expected without service_role key):", response.status, text);
    console.log("\n=== MANUAL ACTION REQUIRED ===");
    console.log("You need to run the SQL migration in the Supabase SQL Editor:");
    console.log("1. Go to: https://supabase.com/dashboard/project/uqrahukjxbugcokxmkfm/sql");
    console.log("2. Paste and run the SQL from:");
    console.log("   supabase/migrations/20260528100000_erp_invoices_and_storage.sql");
    console.log("3. After running, refresh your app — invoice persistence will work.\n");

    console.log("--- SQL TO RUN ---");
    console.log(sql);
    console.log("--- END SQL ---\n");
  } else {
    const data = await response.json();
    console.log("Migration applied successfully!", data);
  }
}

applyMigration();
