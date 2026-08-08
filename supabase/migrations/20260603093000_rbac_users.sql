-- ============================================================
-- FleetNova RBAC & User Management System Migration
-- ============================================================

-- Create users table
CREATE TABLE IF NOT EXISTS public.users (
  id         UUID PRIMARY KEY,
  email      TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('OWNER', 'ADMIN', 'CLIENT')) DEFAULT 'CLIENT',
  status     TEXT NOT NULL CHECK (status IN ('ACTIVE', 'DISABLED')) DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create RBAC audit logs table
CREATE TABLE IF NOT EXISTS public.rbac_audit_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_email TEXT NOT NULL,
  action      TEXT NOT NULL,
  details     TEXT NOT NULL
);

-- Enable RLS on public.users
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Enable RLS on public.rbac_audit_logs
ALTER TABLE public.rbac_audit_logs ENABLE ROW LEVEL SECURITY;

-- Policies for public.users
CREATE POLICY "Allow anyone to read user list" ON public.users
  FOR SELECT USING (true);

CREATE POLICY "Allow admin/owner to update user status/roles" ON public.users
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND role = 'OWNER'
    )
    OR id = auth.uid()
  );

CREATE POLICY "Allow owner to insert users" ON public.users
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND role = 'OWNER'
    )
  );

CREATE POLICY "Allow owner to delete users" ON public.users
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND role = 'OWNER'
    )
  );

-- Policies for public.rbac_audit_logs
CREATE POLICY "Allow authenticated users to read audit logs" ON public.rbac_audit_logs
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Allow authenticated users to insert audit logs" ON public.rbac_audit_logs
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- Trigger to automatically synchronize profile/auth.users registration
CREATE OR REPLACE FUNCTION public.handle_new_registered_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.users (id, email, name, role, status)
  VALUES (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'operator_name', split_part(new.email,'@',1)),
    CASE WHEN new.email = '20240802346@dypiu.ac.in' THEN 'OWNER' ELSE 'CLIENT' END,
    'ACTIVE'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS trg_auth_user_created_rbac ON auth.users;
CREATE TRIGGER trg_auth_user_created_rbac
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_registered_user();
