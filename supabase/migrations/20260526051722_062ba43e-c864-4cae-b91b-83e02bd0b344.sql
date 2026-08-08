
-- profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  tenant_id uuid not null default gen_random_uuid(),
  tenant_name text not null,
  operator_name text not null,
  work_email text not null,
  phone text,
  fleet_size int,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
  for select to authenticated using (auth.uid() = id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (auth.uid() = id);

-- helper: current tenant_id from the caller
create or replace function public.current_tenant_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select tenant_id from public.profiles where id = auth.uid()
$$;

-- trips
create type public.invoice_status as enum ('PAID','PENDING','OVERDUE');

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  client text not null,
  truck text not null default '',
  origin text not null,
  destination text not null,
  material text not null default '',
  tons numeric not null default 0,
  freight numeric not null default 0,
  tax numeric not null default 0,
  total numeric not null default 0,
  status public.invoice_status not null default 'PENDING',
  trip_date date not null default current_date,
  created_at timestamptz not null default now()
);

create index trips_tenant_idx on public.trips(tenant_id, created_at desc);

alter table public.trips enable row level security;

create policy "trips_tenant_select" on public.trips
  for select to authenticated
  using (tenant_id = public.current_tenant_id());
create policy "trips_tenant_insert" on public.trips
  for insert to authenticated
  with check (tenant_id = public.current_tenant_id() and created_by = auth.uid());
create policy "trips_tenant_update" on public.trips
  for update to authenticated
  using (tenant_id = public.current_tenant_id());
create policy "trips_tenant_delete" on public.trips
  for delete to authenticated
  using (tenant_id = public.current_tenant_id());

-- auto-create profile on signup using metadata
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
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

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
