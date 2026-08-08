-- ============================================================
-- ERP ROLLBACK MIGRATION
-- Run this to completely remove all ERP tables
-- Does NOT touch: profiles, trips, invoice tables
-- ============================================================

drop table if exists public.erp_feature_flags  cascade;
drop table if exists public.erp_notifications  cascade;
drop table if exists public.erp_audit_logs     cascade;
drop table if exists public.erp_expenses       cascade;
drop table if exists public.erp_vendors        cascade;
drop table if exists public.erp_trips          cascade;
drop table if exists public.erp_drivers        cascade;
drop table if exists public.erp_vehicles       cascade;

-- Drop enums only if they exist and are unused
drop type if exists public.erp_vehicle_status  cascade;
drop type if exists public.erp_driver_status   cascade;
drop type if exists public.erp_trip_status     cascade;
drop type if exists public.erp_expense_cat     cascade;
drop type if exists public.erp_approval_status cascade;
drop type if exists public.erp_vendor_type     cascade;
drop type if exists public.erp_notif_type      cascade;
