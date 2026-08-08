-- ============================================================
-- FLEET ERP FOUNDATION – PHASE 1
-- Created: 2026-05-27
-- IMPORTANT: Does NOT alter existing tables (profiles, trips).
-- All new tables are fully isolated with their own RLS.
-- ============================================================

-- ─── ENUMS ──────────────────────────────────────────────────

create type public.erp_vehicle_status  as enum ('ACTIVE','IN_TRIP','SERVICE','BLOCKED','EXPIRED_DOCUMENTS');
create type public.erp_driver_status   as enum ('ACTIVE','ON_TRIP','ON_LEAVE','BLOCKED');
create type public.erp_trip_status     as enum ('PLANNED','RUNNING','COMPLETED','SETTLED');
create type public.erp_expense_cat     as enum ('FUEL','REPAIR','FOOD','HOTEL','DRIVER_ADVANCE','PARKING','TOLL','EMERGENCY');
create type public.erp_approval_status as enum ('PENDING','APPROVED','REJECTED');
create type public.erp_vendor_type     as enum ('MECHANIC','FUEL_STATION','TYRE_VENDOR','REPAIR_SHOP','PARTS_SUPPLIER');
create type public.erp_notif_type      as enum ('INSURANCE_EXPIRY','PERMIT_EXPIRY','TRIP_COMPLETION','EXPENSE_PENDING','INVOICE_OVERDUE','DOCUMENT_EXPIRY');

-- ─── VEHICLES ────────────────────────────────────────────────

create table public.erp_vehicles (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null,
  vehicle_id          text not null,
  registration_number text not null,
  vehicle_type        text not null default '',
  capacity_tons       numeric not null default 0,
  owner_type          text not null default 'OWNED',  -- OWNED / LEASED / HIRED
  insurance_status    text not null default 'VALID',
  insurance_expiry    date,
  permit_status       text not null default 'VALID',
  permit_expiry       date,
  fitness_expiry      date,
  rc_document_url     text,
  insurance_doc_url   text,
  status              public.erp_vehicle_status not null default 'ACTIVE',
  notes               text,
  deleted_at          timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index erp_vehicles_tenant_idx on public.erp_vehicles(tenant_id);
alter table public.erp_vehicles enable row level security;

create policy "erp_vehicles_tenant_all" on public.erp_vehicles
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

-- ─── DRIVERS ─────────────────────────────────────────────────

create table public.erp_drivers (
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
  status            public.erp_driver_status not null default 'ACTIVE',
  notes             text,
  deleted_at        timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index erp_drivers_tenant_idx on public.erp_drivers(tenant_id);
alter table public.erp_drivers enable row level security;

create policy "erp_drivers_tenant_all" on public.erp_drivers
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

-- ─── ERP TRIPS (independent from billing trips) ──────────────

create table public.erp_trips (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null,
  trip_ref        text not null,
  vehicle_id      uuid references public.erp_vehicles(id) on delete set null,
  driver_id       uuid references public.erp_drivers(id) on delete set null,
  billing_trip_id uuid,  -- optional soft-link to public.trips
  source          text not null,
  destination     text not null,
  customer        text not null default '',
  start_date      date,
  end_date        date,
  distance_km     numeric default 0,
  estimated_cost  numeric default 0,
  actual_cost     numeric default 0,
  status          public.erp_trip_status not null default 'PLANNED',
  notes           text,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index erp_trips_tenant_idx on public.erp_trips(tenant_id);
alter table public.erp_trips enable row level security;

create policy "erp_trips_tenant_all" on public.erp_trips
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

-- ─── VENDORS ─────────────────────────────────────────────────

create table public.erp_vendors (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null,
  vendor_name   text not null,
  vendor_type   public.erp_vendor_type not null,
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

create index erp_vendors_tenant_idx on public.erp_vendors(tenant_id);
alter table public.erp_vendors enable row level security;

create policy "erp_vendors_tenant_all" on public.erp_vendors
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

-- ─── EXPENSES ─────────────────────────────────────────────────

create table public.erp_expenses (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null,
  erp_trip_id     uuid references public.erp_trips(id) on delete set null,
  vehicle_id      uuid references public.erp_vehicles(id) on delete set null,
  vendor_id       uuid references public.erp_vendors(id) on delete set null,
  category        public.erp_expense_cat not null,
  amount          numeric not null default 0,
  description     text,
  receipt_url     text,
  expense_date    date not null default current_date,
  approval_status public.erp_approval_status not null default 'PENDING',
  approved_by     uuid references auth.users(id) on delete set null,
  notes           text,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index erp_expenses_tenant_idx on public.erp_expenses(tenant_id);
alter table public.erp_expenses enable row level security;

create policy "erp_expenses_tenant_all" on public.erp_expenses
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

-- ─── AUDIT LOGS (immutable) ───────────────────────────────────

create table public.erp_audit_logs (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  user_id     uuid references auth.users(id) on delete set null,
  action      text not null,
  entity_type text not null,
  entity_id   text,
  old_value   jsonb,
  new_value   jsonb,
  created_at  timestamptz not null default now()
  -- no updated_at / deleted_at — logs are immutable
);

create index erp_audit_tenant_idx on public.erp_audit_logs(tenant_id, created_at desc);
alter table public.erp_audit_logs enable row level security;

create policy "erp_audit_tenant_select" on public.erp_audit_logs
  for select to authenticated
  using (tenant_id = public.current_tenant_id());

create policy "erp_audit_tenant_insert" on public.erp_audit_logs
  for insert to authenticated
  with check (tenant_id = public.current_tenant_id());

-- Prevent update/delete on audit logs (immutable)
create policy "erp_audit_no_update" on public.erp_audit_logs
  for update to authenticated using (false);
create policy "erp_audit_no_delete" on public.erp_audit_logs
  for delete to authenticated using (false);

-- ─── NOTIFICATIONS ───────────────────────────────────────────

create table public.erp_notifications (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  user_id     uuid references auth.users(id) on delete cascade,
  type        public.erp_notif_type not null,
  title       text not null,
  message     text not null,
  entity_type text,
  entity_id   text,
  is_read     boolean not null default false,
  created_at  timestamptz not null default now()
);

create index erp_notif_tenant_idx on public.erp_notifications(tenant_id, is_read, created_at desc);
alter table public.erp_notifications enable row level security;

create policy "erp_notif_tenant_all" on public.erp_notifications
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

-- ─── FEATURE FLAGS ────────────────────────────────────────────

create table public.erp_feature_flags (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  flag_key    text not null,
  is_enabled  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (tenant_id, flag_key)
);

alter table public.erp_feature_flags enable row level security;

create policy "erp_flags_tenant_all" on public.erp_feature_flags
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());
