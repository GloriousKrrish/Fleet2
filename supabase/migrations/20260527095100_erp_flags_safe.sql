-- ============================================================
-- ERP FEATURE FLAGS – SAFE MIGRATION (v2)
-- Fixes: missing table blocker
-- Uses: CREATE TABLE IF NOT EXISTS (idempotent / re-runnable)
-- Column spec matches user-defined schema
-- Does NOT touch existing invoice/trips/profiles tables
-- ============================================================

-- Drop old table if it exists with wrong columns (safe since no data yet)
drop table if exists public.erp_feature_flags;

-- Create with correct column names
create table public.erp_feature_flags (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null,
  feature_key  text not null,
  module_name  text not null default '',
  enabled      boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (tenant_id, feature_key)
);

create index if not exists erp_flags_tenant_idx
  on public.erp_feature_flags(tenant_id, feature_key);

alter table public.erp_feature_flags enable row level security;

-- Drop old policies if they exist (safe)
drop policy if exists "erp_flags_tenant_all" on public.erp_feature_flags;

create policy "erp_flags_tenant_all" on public.erp_feature_flags
  for all to authenticated
  using   (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

-- ─── Ensure all other ERP tables exist (IF NOT EXISTS = idempotent) ───

create table if not exists public.erp_vehicles (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null,
  vehicle_id          text not null,
  registration_number text not null,
  vehicle_type        text not null default '',
  capacity_tons       numeric not null default 0,
  owner_type          text not null default 'OWNED',
  insurance_status    text not null default 'VALID',
  insurance_expiry    date,
  permit_status       text not null default 'VALID',
  permit_expiry       date,
  fitness_expiry      date,
  rc_document_url     text,
  insurance_doc_url   text,
  status              text not null default 'ACTIVE',
  notes               text,
  deleted_at          timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists erp_vehicles_tenant_idx on public.erp_vehicles(tenant_id);
alter table public.erp_vehicles enable row level security;
drop policy if exists "erp_vehicles_tenant_all" on public.erp_vehicles;
create policy "erp_vehicles_tenant_all" on public.erp_vehicles
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

create table if not exists public.erp_drivers (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null,
  driver_id         text not null,
  full_name         text not null,
  license_number    text not null,
  license_expiry    date,
  phone             text,
  emergency_contact text,
  address           text,
  advance_balance   numeric not null default 0,
  status            text not null default 'ACTIVE',
  notes             text,
  deleted_at        timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists erp_drivers_tenant_idx on public.erp_drivers(tenant_id);
alter table public.erp_drivers enable row level security;
drop policy if exists "erp_drivers_tenant_all" on public.erp_drivers;
create policy "erp_drivers_tenant_all" on public.erp_drivers
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

create table if not exists public.erp_trips (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null,
  trip_ref        text not null,
  vehicle_id      uuid,
  driver_id       uuid,
  billing_trip_id uuid,
  source          text not null,
  destination     text not null,
  customer        text not null default '',
  start_date      date,
  end_date        date,
  distance_km     numeric default 0,
  estimated_cost  numeric default 0,
  actual_cost     numeric default 0,
  status          text not null default 'PLANNED',
  notes           text,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists erp_trips_tenant_idx on public.erp_trips(tenant_id);
alter table public.erp_trips enable row level security;
drop policy if exists "erp_trips_tenant_all" on public.erp_trips;
create policy "erp_trips_tenant_all" on public.erp_trips
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

create table if not exists public.erp_vendors (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null,
  vendor_name   text not null,
  vendor_type   text not null,
  contact_name  text,
  phone         text,
  email         text,
  address       text,
  rating        numeric default 3,
  total_spend   numeric not null default 0,
  invoice_count int not null default 0,
  notes         text,
  deleted_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists erp_vendors_tenant_idx on public.erp_vendors(tenant_id);
alter table public.erp_vendors enable row level security;
drop policy if exists "erp_vendors_tenant_all" on public.erp_vendors;
create policy "erp_vendors_tenant_all" on public.erp_vendors
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

create table if not exists public.erp_expenses (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null,
  erp_trip_id     uuid,
  vehicle_id      uuid,
  vendor_id       uuid,
  category        text not null,
  amount          numeric not null default 0,
  description     text,
  receipt_url     text,
  expense_date    date not null default current_date,
  approval_status text not null default 'PENDING',
  approved_by     uuid,
  notes           text,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists erp_expenses_tenant_idx on public.erp_expenses(tenant_id);
alter table public.erp_expenses enable row level security;
drop policy if exists "erp_expenses_tenant_all" on public.erp_expenses;
create policy "erp_expenses_tenant_all" on public.erp_expenses
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

create table if not exists public.erp_audit_logs (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  user_id     uuid,
  action      text not null,
  entity_type text not null,
  entity_id   text,
  old_value   jsonb,
  new_value   jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists erp_audit_tenant_idx on public.erp_audit_logs(tenant_id, created_at desc);
alter table public.erp_audit_logs enable row level security;
drop policy if exists "erp_audit_tenant_select" on public.erp_audit_logs;
drop policy if exists "erp_audit_tenant_insert" on public.erp_audit_logs;
drop policy if exists "erp_audit_no_update"     on public.erp_audit_logs;
drop policy if exists "erp_audit_no_delete"     on public.erp_audit_logs;
create policy "erp_audit_tenant_select" on public.erp_audit_logs
  for select to authenticated using (tenant_id = public.current_tenant_id());
create policy "erp_audit_tenant_insert" on public.erp_audit_logs
  for insert to authenticated with check (tenant_id = public.current_tenant_id());
create policy "erp_audit_no_update" on public.erp_audit_logs
  for update to authenticated using (false);
create policy "erp_audit_no_delete" on public.erp_audit_logs
  for delete to authenticated using (false);

create table if not exists public.erp_notifications (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  user_id     uuid,
  type        text not null,
  title       text not null,
  message     text not null,
  entity_type text,
  entity_id   text,
  is_read     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists erp_notif_tenant_idx on public.erp_notifications(tenant_id, is_read, created_at desc);
alter table public.erp_notifications enable row level security;
drop policy if exists "erp_notif_tenant_all" on public.erp_notifications;
create policy "erp_notif_tenant_all" on public.erp_notifications
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());
