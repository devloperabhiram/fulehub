-- FUELVERSE Petrol Pump Business OS & 15 Intelligence Systems (100% Software-Based, Zero Hardware Dependency)
-- Run via: npm run db:migrate -w @fuelverse/api

-- 1. Fuel Operations Management (Manual Totalizer & Price Registry)
CREATE TABLE IF NOT EXISTS fuel_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NOT NULL REFERENCES stations(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'PETROL' CHECK (category IN ('PETROL', 'DIESEL', 'PREMIUM_PETROL', 'CNG', 'EV_CHARGE', 'OTHER')),
  unit TEXT NOT NULL DEFAULT 'LITRE',
  current_price NUMERIC(10, 2) NOT NULL CHECK (current_price >= 0),
  gst_rate_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (station_id, code)
);

CREATE TABLE IF NOT EXISTS fuel_price_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fuel_product_id UUID NOT NULL REFERENCES fuel_products(id) ON DELETE CASCADE,
  previous_price NUMERIC(10, 2) NULL,
  new_price NUMERIC(10, 2) NOT NULL,
  effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  changed_by UUID NULL REFERENCES users(id),
  reason TEXT NULL
);

CREATE TABLE IF NOT EXISTS fuel_nozzles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NOT NULL REFERENCES stations(id),
  fuel_product_id UUID NOT NULL REFERENCES fuel_products(id),
  dispenser_code TEXT NOT NULL,
  nozzle_code TEXT NOT NULL,
  current_totalizer NUMERIC(14, 3) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'MAINTENANCE', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (station_id, dispenser_code, nozzle_code)
);

-- 2. Tank & Inventory Management (Manual Dip, Density, Temperature & Deliveries)
CREATE TABLE IF NOT EXISTS fuel_tanks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NOT NULL REFERENCES stations(id),
  fuel_product_id UUID NOT NULL REFERENCES fuel_products(id),
  tank_code TEXT NOT NULL,
  name TEXT NOT NULL,
  capacity_liters NUMERIC(12, 2) NOT NULL CHECK (capacity_liters > 0),
  opening_stock_liters NUMERIC(12, 2) NOT NULL DEFAULT 0,
  book_stock_liters NUMERIC(12, 2) NOT NULL DEFAULT 0,
  reorder_level_liters NUMERIC(12, 2) NOT NULL DEFAULT 2000,
  calibration_chart_notes TEXT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CLEANING', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (station_id, tank_code)
);

CREATE TABLE IF NOT EXISTS tank_dip_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NOT NULL REFERENCES stations(id),
  tank_id UUID NOT NULL REFERENCES fuel_tanks(id) ON DELETE CASCADE,
  dip_mm NUMERIC(8, 2) NULL,
  physical_liters NUMERIC(12, 2) NOT NULL,
  book_liters_snapshot NUMERIC(12, 2) NOT NULL,
  variance_liters NUMERIC(12, 2) NOT NULL,
  density_kg_m3 NUMERIC(7, 2) NULL,
  temperature_c NUMERIC(5, 2) NULL,
  notes TEXT NULL,
  recorded_by UUID NULL REFERENCES users(id),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Shift Management (Configurable Shifts, Collections & Settlement)
CREATE TABLE IF NOT EXISTS pump_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NOT NULL REFERENCES stations(id),
  shift_name TEXT NOT NULL CHECK (shift_name IN ('MORNING', 'AFTERNOON', 'NIGHT', 'GENERAL')),
  shift_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'SUBMITTED', 'VERIFIED', 'APPROVED')),
  cash_collected NUMERIC(12, 2) NOT NULL DEFAULT 0,
  upi_collected NUMERIC(12, 2) NOT NULL DEFAULT 0,
  card_collected NUMERIC(12, 2) NOT NULL DEFAULT 0,
  credit_collected NUMERIC(12, 2) NOT NULL DEFAULT 0,
  expense_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  expected_sales_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  variance_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  handover_notes TEXT NULL,
  opened_by UUID NULL REFERENCES users(id),
  verified_by UUID NULL REFERENCES users(id),
  approved_by UUID NULL REFERENCES users(id),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS pump_shifts_org_idx ON pump_shifts(organization_id, station_id, shift_date DESC);

CREATE TABLE IF NOT EXISTS nozzle_readings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NOT NULL REFERENCES stations(id),
  nozzle_id UUID NOT NULL REFERENCES fuel_nozzles(id),
  shift_id UUID NULL REFERENCES pump_shifts(id),
  opening_reading NUMERIC(14, 3) NOT NULL,
  closing_reading NUMERIC(14, 3) NOT NULL,
  test_liters NUMERIC(10, 3) NOT NULL DEFAULT 0,
  self_use_liters NUMERIC(10, 3) NOT NULL DEFAULT 0,
  net_sold_liters NUMERIC(14, 3) NOT NULL,
  unit_price NUMERIC(10, 2) NOT NULL,
  gross_amount NUMERIC(12, 2) NOT NULL,
  entry_source TEXT NOT NULL DEFAULT 'MANUAL' CHECK (entry_source IN ('MANUAL', 'CSV_IMPORT', 'OFFLINE_SYNC')),
  client_idempotency_key TEXT NULL UNIQUE,
  recorded_by UUID NULL REFERENCES users(id),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS nozzle_readings_org_idx ON nozzle_readings(organization_id, station_id, recorded_at DESC);

-- 4. Supplier & Procurement Management
CREATE TABLE IF NOT EXISTS suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'FUEL_OMC',
  gstin TEXT NULL,
  contact_name TEXT NULL,
  phone TEXT NULL,
  email TEXT NULL,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 4.5,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tanker_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NOT NULL REFERENCES stations(id),
  tank_id UUID NOT NULL REFERENCES fuel_tanks(id),
  supplier_id UUID NULL REFERENCES suppliers(id),
  invoice_number TEXT NOT NULL,
  vehicle_number TEXT NULL,
  quantity_liters NUMERIC(12, 2) NOT NULL CHECK (quantity_liters > 0),
  density_kg_m3 NUMERIC(7, 2) NULL,
  temperature_c NUMERIC(5, 2) NULL,
  invoice_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  recorded_by UUID NULL REFERENCES users(id),
  delivered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NULL REFERENCES stations(id),
  supplier_id UUID NOT NULL REFERENCES suppliers(id),
  po_number TEXT NOT NULL,
  item_summary TEXT NOT NULL,
  quoted_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  quotation_notes TEXT NULL,
  status TEXT NOT NULL DEFAULT 'QUOTED' CHECK (status IN ('QUOTED', 'APPROVED', 'ORDERED', 'RECEIVED', 'PAID', 'CANCELLED')),
  created_by UUID NULL REFERENCES users(id),
  approved_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Finance & Accounting ERP (Reversal-Safe Ledger & Statement Matching)
CREATE TABLE IF NOT EXISTS ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NULL REFERENCES stations(id),
  register_type TEXT NOT NULL CHECK (register_type IN ('CASH_BOOK', 'BANK_BOOK', 'SALES', 'PURCHASE', 'EXPENSE', 'CREDIT_LEDGER', 'GST')),
  direction TEXT NOT NULL CHECK (direction IN ('INFLOW', 'OUTFLOW')),
  account_name TEXT NOT NULL,
  counterparty_name TEXT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  gst_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_mode TEXT NOT NULL DEFAULT 'CASH' CHECK (payment_mode IN ('CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'CREDIT')),
  reference_code TEXT NULL,
  description TEXT NOT NULL,
  is_reconciled BOOLEAN NOT NULL DEFAULT FALSE,
  is_reversal BOOLEAN NOT NULL DEFAULT FALSE,
  reversed_entry_id UUID NULL REFERENCES ledger_entries(id),
  approval_status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  created_by UUID NULL REFERENCES users(id),
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ledger_entries_org_idx ON ledger_entries(organization_id, register_type, entry_date DESC);

CREATE TABLE IF NOT EXISTS bank_upi_statements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NULL REFERENCES stations(id),
  channel TEXT NOT NULL CHECK (channel IN ('BANK', 'UPI', 'CARD')),
  txn_ref TEXT NOT NULL,
  txn_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amount NUMERIC(12, 2) NOT NULL,
  narration TEXT NULL,
  match_status TEXT NOT NULL DEFAULT 'UNMATCHED' CHECK (match_status IN ('UNMATCHED', 'MATCHED', 'DUPLICATE_FLAGGED')),
  matched_ledger_id UUID NULL REFERENCES ledger_entries(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Employee & HR Management
CREATE TABLE IF NOT EXISTS employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NULL REFERENCES stations(id),
  user_id UUID NULL REFERENCES users(id),
  full_name TEXT NOT NULL,
  phone TEXT NULL,
  role_title TEXT NOT NULL,
  shift_preference TEXT NOT NULL DEFAULT 'MORNING',
  monthly_salary NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ON_LEAVE', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS employee_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL CHECK (status IN ('PRESENT', 'ABSENT', 'LEAVE', 'HALF_DAY')),
  overtime_hours NUMERIC(5, 2) NOT NULL DEFAULT 0,
  advance_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  notes TEXT NULL,
  recorded_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Fleet & Credit Management
CREATE TABLE IF NOT EXISTS fleet_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  user_id UUID NULL REFERENCES users(id),
  company_name TEXT NOT NULL,
  contact_name TEXT NULL,
  phone TEXT NULL,
  gstin TEXT NULL,
  credit_limit NUMERIC(12, 2) NOT NULL DEFAULT 50000,
  outstanding_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'HOLD', 'SUSPENDED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fleet_vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fleet_account_id UUID NOT NULL REFERENCES fleet_accounts(id) ON DELETE CASCADE,
  vehicle_number TEXT NOT NULL,
  driver_name TEXT NULL,
  driver_phone TEXT NULL,
  fuel_preference TEXT NOT NULL DEFAULT 'DIESEL',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  UNIQUE (fleet_account_id, vehicle_number)
);

CREATE TABLE IF NOT EXISTS fleet_credit_slips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NOT NULL REFERENCES stations(id),
  fleet_account_id UUID NOT NULL REFERENCES fleet_accounts(id),
  vehicle_id UUID NULL REFERENCES fleet_vehicles(id),
  slip_number TEXT NOT NULL,
  fuel_name TEXT NOT NULL,
  liters NUMERIC(10, 2) NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'SETTLED', 'REJECTED')),
  issued_by UUID NULL REFERENCES users(id),
  approved_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Customer CRM & Loyalty
CREATE TABLE IF NOT EXISTS crm_customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  user_id UUID NULL REFERENCES users(id),
  full_name TEXT NOT NULL,
  phone TEXT NULL,
  email TEXT NULL,
  segment TEXT NOT NULL DEFAULT 'REGULAR' CHECK (segment IN ('REGULAR', 'PREMIUM', 'CORPORATE', 'AT_RISK')),
  loyalty_points INTEGER NOT NULL DEFAULT 0,
  wallet_balance NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_spend NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS crm_engagements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  customer_id UUID NULL REFERENCES crm_customers(id),
  kind TEXT NOT NULL CHECK (kind IN ('RECEIPT', 'OFFER', 'COUPON', 'FEEDBACK', 'COMPLAINT')),
  title TEXT NOT NULL,
  detail TEXT NULL,
  points_delta INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Lubricant & General Store Management
CREATE TABLE IF NOT EXISTS store_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NOT NULL REFERENCES stations(id),
  sku_code TEXT NOT NULL,
  barcode TEXT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'LUBRICANT',
  cost_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  unit_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  stock_qty INTEGER NOT NULL DEFAULT 0,
  reorder_level INTEGER NOT NULL DEFAULT 5,
  expiry_date DATE NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (station_id, sku_code)
);

-- 10. Maintenance, Safety & Compliance Management (Zero Sensor Dependency)
CREATE TABLE IF NOT EXISTS maintenance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NOT NULL REFERENCES stations(id),
  equipment_name TEXT NOT NULL,
  record_type TEXT NOT NULL CHECK (record_type IN ('SCHEDULE', 'SERVICE', 'REPAIR', 'SAFETY_CHECKLIST', 'INCIDENT', 'LICENCE')),
  due_date DATE NULL,
  expiry_date DATE NULL,
  cost_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'COMPLETED', 'OVERDUE', 'OPEN', 'RESOLVED')),
  notes TEXT NULL,
  recorded_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Central Exception Centre, Multi-Level Approval Engine, Workflows, Documents, Marketplace & Business Copilot
CREATE TABLE IF NOT EXISTS business_exceptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exception_code TEXT NOT NULL UNIQUE,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NULL REFERENCES stations(id),
  category TEXT NOT NULL CHECK (category IN ('STOCK_VARIANCE', 'CASH_VARIANCE', 'DUPLICATE_RECORD', 'UNMATCHED_SETTLEMENT', 'OVERDUE_CREDIT', 'ANOMALY_REVIEW')),
  severity TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'UNDER_REVIEW', 'AWAITING_APPROVAL', 'RESOLVED', 'CLOSED')),
  title TEXT NOT NULL,
  reference_type TEXT NULL,
  reference_id TEXT NULL,
  variance_value NUMERIC(12, 2) NOT NULL DEFAULT 0,
  evidence JSONB NOT NULL DEFAULT '{}'::JSONB,
  responsible_user_id UUID NULL REFERENCES users(id),
  reviewer_user_id UUID NULL REFERENCES users(id),
  approval_history JSONB NOT NULL DEFAULT '[]'::JSONB,
  resolution_notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS business_exceptions_org_idx ON business_exceptions(organization_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS business_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NULL REFERENCES stations(id),
  approval_type TEXT NOT NULL CHECK (approval_type IN ('SHIFT_SETTLEMENT', 'FLEET_CREDIT_SLIP', 'FINANCE_REVERSAL', 'PURCHASE_ORDER', 'AI_PROPOSED_CHANGE')),
  target_entity TEXT NOT NULL,
  target_id TEXT NOT NULL,
  title TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  payload JSONB NOT NULL DEFAULT '{}'::JSONB,
  requested_by UUID NULL REFERENCES users(id),
  decided_by UUID NULL REFERENCES users(id),
  decision_notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS business_workflows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  trigger_type TEXT NOT NULL DEFAULT 'MANUAL',
  blocks JSONB NOT NULL DEFAULT '[]'::JSONB,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_run_at TIMESTAMPTZ NULL,
  last_status TEXT NOT NULL DEFAULT 'IDLE',
  created_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS business_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NULL REFERENCES stations(id),
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'INVOICE' CHECK (category IN ('INVOICE', 'LICENCE', 'BANK_STATEMENT', 'CALIBRATION', 'EVIDENCE', 'REPORT')),
  file_name TEXT NOT NULL,
  extracted_fields JSONB NOT NULL DEFAULT '{}'::JSONB,
  expiry_date DATE NULL,
  version INTEGER NOT NULL DEFAULT 1,
  human_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_by UUID NULL REFERENCES users(id),
  uploaded_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS business_marketplace_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('FUEL_SUPPLIER', 'LUBRICANT_DISTRIBUTOR', 'ACCOUNTING_CA', 'MAINTENANCE_SERVICE', 'CALIBRATION_AGENCY')),
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO business_marketplace_listings (name, category, city, state, verified, summary) VALUES
  ('Bharat PetroChem Lubricants', 'LUBRICANT_DISTRIBUTOR', 'Pune', 'Maharashtra', TRUE, 'Authorized bulk engine oils, DEF, and forecourt consumables supplier.'),
  ('Kalinga Tax & Pump CA Associates', 'ACCOUNTING_CA', 'Bhubaneswar', 'Odisha', TRUE, 'GST reconciliation, OMC ledger audit, and monthly pump accounting specialists.'),
  ('SafeForecourt Calibration & Fire Services', 'MAINTENANCE_SERVICE', 'Lucknow', 'Uttar Pradesh', TRUE, 'Manual pump calibration certificates, PESO compliance audits, and fire safety checks.')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS business_marketplace_enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  listing_id UUID NOT NULL REFERENCES business_marketplace_listings(id),
  subject TEXT NOT NULL,
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED', 'QUOTED', 'BOOKED', 'CLOSED')),
  created_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS business_copilot_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  user_id UUID NOT NULL REFERENCES users(id),
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'hi', 'or')),
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  citations JSONB NOT NULL DEFAULT '[]'::JSONB,
  confidence_pct INTEGER NOT NULL DEFAULT 85,
  requires_human_approval BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
