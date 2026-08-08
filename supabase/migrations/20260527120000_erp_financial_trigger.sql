-- ============================================================
-- SQL MIGRATION — FINANCIAL ATOMICITY & LEDGER INTEGRITY
-- Description: Automatically updates driver advance balances and
-- vendor spend aggregates atomically upon expense approvals.
-- ============================================================

CREATE OR REPLACE FUNCTION public.fn_sync_erp_expense_balances()
RETURNS TRIGGER AS $$
DECLARE
  v_driver_id UUID;
BEGIN
  -- 1. REVERSE OLD RECORD (if it was APPROVED)
  IF (TG_OP = 'DELETE' OR TG_OP = 'UPDATE') AND (OLD.approval_status = 'APPROVED') THEN
    -- Deduct from Vendor Aggregates
    IF OLD.vendor_id IS NOT NULL THEN
      UPDATE public.erp_vendors
      SET total_spend = COALESCE(total_spend, 0) - OLD.amount,
          invoice_count = GREATEST(0, COALESCE(invoice_count, 0) - 1)
      WHERE id = OLD.vendor_id;
    END IF;

    -- Deduct from Driver Advance Balance (lookup driver via trip)
    IF OLD.category = 'DRIVER_ADVANCE' AND OLD.erp_trip_id IS NOT NULL THEN
      SELECT driver_id INTO v_driver_id
      FROM public.erp_trips
      WHERE id = OLD.erp_trip_id;

      IF v_driver_id IS NOT NULL THEN
        UPDATE public.erp_drivers
        SET advance_balance = COALESCE(advance_balance, 0) - OLD.amount
        WHERE id = v_driver_id;
      END IF;
    END IF;
  END IF;

  -- 2. APPLY NEW RECORD (if it is APPROVED)
  IF (TG_OP = 'INSERT' OR TG_OP = 'UPDATE') AND (NEW.approval_status = 'APPROVED') THEN
    -- Add to Vendor Aggregates
    IF NEW.vendor_id IS NOT NULL THEN
      UPDATE public.erp_vendors
      SET total_spend = COALESCE(total_spend, 0) + NEW.amount,
          invoice_count = COALESCE(invoice_count, 0) + 1
      WHERE id = NEW.vendor_id;
    END IF;

    -- Add to Driver Advance Balance (lookup driver via trip)
    IF NEW.category = 'DRIVER_ADVANCE' AND NEW.erp_trip_id IS NOT NULL THEN
      SELECT driver_id INTO v_driver_id
      FROM public.erp_trips
      WHERE id = NEW.erp_trip_id;

      IF v_driver_id IS NOT NULL THEN
        UPDATE public.erp_drivers
        SET advance_balance = COALESCE(advance_balance, 0) + NEW.amount
        WHERE id = v_driver_id;
      END IF;
    END IF;
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create Trigger on erp_expenses
DROP TRIGGER IF EXISTS trg_sync_erp_expense_balances ON public.erp_expenses;

CREATE TRIGGER trg_sync_erp_expense_balances
AFTER INSERT OR UPDATE OR DELETE ON public.erp_expenses
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_erp_expense_balances();
