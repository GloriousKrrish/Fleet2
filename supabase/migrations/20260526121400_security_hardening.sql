-- ==========================================================================
-- Security hardening migration
-- Fixes linter warnings for current_tenant_id() and handle_new_user()
--
-- Rules enforced:
--   1. Explicit search_path on all functions (prevents search_path injection)
--   2. Least-privilege: revoke EXECUTE from public/anon where not needed
--   3. handle_new_user() MUST remain SECURITY DEFINER because it runs as
--      a trigger on auth.users and needs INSERT on public.profiles
--   4. current_tenant_id() already uses SECURITY INVOKER (migration 3)
--   5. DO NOT disable RLS or weaken any policies
-- ==========================================================================

-- ── current_tenant_id() ──────────────────────────────────────────────────
-- Already SECURITY INVOKER from migration 3.
-- Re-create with explicit search_path = '' to satisfy linter.
-- An empty search_path forces fully-qualified names, preventing injection.
create or replace function public.current_tenant_id()
returns uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select tenant_id from public.profiles where id = auth.uid()
$$;

-- Only authenticated users should call this function
revoke execute on function public.current_tenant_id() from public, anon;
grant execute on function public.current_tenant_id() to authenticated;

-- ── handle_new_user() ────────────────────────────────────────────────────
-- MUST remain SECURITY DEFINER because:
--   - Runs as AFTER INSERT trigger on auth.users
--   - New user has no profile row yet, so RLS would block the INSERT
--   - The function only inserts the caller's own profile row (new.id)
--
-- Security hardening:
--   - search_path = '' prevents search_path injection attacks
--   - All table/function references are fully qualified
--   - REVOKE EXECUTE from all roles (only the trigger calls it)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, tenant_name, operator_name, work_email, phone, fleet_size)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'tenant_name', 'Untitled Tenant'),
    coalesce(new.raw_user_meta_data->>'operator_name', split_part(new.email,'@',1)),
    new.email,
    new.raw_user_meta_data->>'phone',
    nullif(new.raw_user_meta_data->>'fleet_size','')::int
  );
  return new;
end;
$$;

-- Nobody should call this directly; only the trigger invokes it
revoke execute on function public.handle_new_user() from public, anon, authenticated;
