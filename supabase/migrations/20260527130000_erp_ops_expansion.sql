-- ============================================================
-- SQL MIGRATION — ERP OPERATIONS EXPANSION (PHASE 3)
-- Description: Adds schema extensions to support the advanced
-- Trip Command Center, Driver Intelligence, Vehicle Health Center,
-- and Expense Capture Engine.
-- Safe: Uses ADD COLUMN IF NOT EXISTS.
-- ============================================================

-- 1. Extend erp_trips with revenue tracking
ALTER TABLE public.erp_trips 
ADD COLUMN IF NOT EXISTS revenue NUMERIC NOT NULL DEFAULT 0;

-- 2. Extend erp_drivers with performance and duty tracking
ALTER TABLE public.erp_drivers
ADD COLUMN IF NOT EXISTS duty_hours NUMERIC NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS performance_score NUMERIC NOT NULL DEFAULT 100,
ADD COLUMN IF NOT EXISTS rating NUMERIC NOT NULL DEFAULT 5,
ADD COLUMN IF NOT EXISTS photo_url TEXT;

-- 3. Extend erp_vehicles with utilization and health telemetry
ALTER TABLE public.erp_vehicles
ADD COLUMN IF NOT EXISTS utilization_pct NUMERIC NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS idle_days INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS service_due DATE,
ADD COLUMN IF NOT EXISTS maintenance_score NUMERIC NOT NULL DEFAULT 100;

-- 4. Extend erp_expenses with driver reference and receipt URL
ALTER TABLE public.erp_expenses
ADD COLUMN IF NOT EXISTS driver_id UUID REFERENCES public.erp_drivers(id),
ADD COLUMN IF NOT EXISTS receipt_url TEXT;

-- 5. Create index on foreign key for performance
CREATE INDEX IF NOT EXISTS idx_erp_expenses_driver ON public.erp_expenses(driver_id);
-- Sync Trigger: 1
