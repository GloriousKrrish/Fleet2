-- ============================================================
-- Client Booking / Fleet Request System
-- Public visitors submit requests; authenticated owners manage them.
-- ============================================================

CREATE TABLE IF NOT EXISTS client_requests (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Client details
  company_name    TEXT NOT NULL,
  contact_person  TEXT NOT NULL,
  email           TEXT NOT NULL,
  phone           TEXT NOT NULL,
  alternate_phone TEXT DEFAULT '',
  business_type   TEXT DEFAULT '',
  gst_number      TEXT DEFAULT '',
  pan_number      TEXT DEFAULT '',

  -- Route / logistics
  pickup_location  TEXT NOT NULL,
  drop_location    TEXT NOT NULL,
  vehicle_type     TEXT NOT NULL,
  goods_type       TEXT DEFAULT '',
  weight_estimate  TEXT DEFAULT '',
  required_date    DATE,
  urgency          TEXT NOT NULL DEFAULT 'Normal',

  -- Notes
  special_requirements TEXT DEFAULT '',
  notes                TEXT DEFAULT '',

  -- Workflow
  status TEXT NOT NULL DEFAULT 'Pending',
  owner_notes TEXT DEFAULT ''
);

-- Trigger: auto-update updated_at on row modification
CREATE OR REPLACE FUNCTION update_client_requests_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_client_requests_updated_at ON client_requests;
CREATE TRIGGER trg_client_requests_updated_at
  BEFORE UPDATE ON client_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_client_requests_updated_at();

-- ============================================================
-- RLS Policies
-- ============================================================
ALTER TABLE client_requests ENABLE ROW LEVEL SECURITY;

-- 1. Anyone (including anonymous / unauthenticated) can INSERT a request
CREATE POLICY "Anyone can submit a fleet request"
  ON client_requests
  FOR INSERT
  WITH CHECK (true);

-- 2. Only authenticated users can SELECT requests
CREATE POLICY "Authenticated users can view requests"
  ON client_requests
  FOR SELECT
  USING (auth.role() = 'authenticated');

-- 3. Only authenticated users can UPDATE requests (status changes, notes)
CREATE POLICY "Authenticated users can update requests"
  ON client_requests
  FOR UPDATE
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

-- 4. Only authenticated users can DELETE requests
CREATE POLICY "Authenticated users can delete requests"
  ON client_requests
  FOR DELETE
  USING (auth.role() = 'authenticated');

-- Index for fast status filtering
CREATE INDEX IF NOT EXISTS idx_client_requests_status ON client_requests (status);
CREATE INDEX IF NOT EXISTS idx_client_requests_created ON client_requests (created_at DESC);
