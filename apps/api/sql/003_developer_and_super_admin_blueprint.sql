-- FUELVERSE Enterprise Super Admin & Developer Command Centre Schema
-- Run via: npm run db:migrate -w @fuelverse/api

-- 1. User security, verification, session & developer RBAC extensions
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS phone TEXT NULL,
  ADD COLUMN IF NOT EXISTS designation TEXT NULL,
  ADD COLUMN IF NOT EXISTS department TEXT NULL,
  ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS last_login_ip INET NULL,
  ADD COLUMN IF NOT EXISTS failed_login_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS developer_role TEXT NULL,
  ADD COLUMN IF NOT EXISTS developer_permissions JSONB NOT NULL DEFAULT '[]'::JSONB;

-- 2. Organization & Station business profile extensions
ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS legal_name TEXT NULL,
  ADD COLUMN IF NOT EXISTS registration_number TEXT NULL,
  ADD COLUMN IF NOT EXISTS gstin TEXT NULL,
  ADD COLUMN IF NOT EXISTS owner_phone TEXT NULL,
  ADD COLUMN IF NOT EXISTS address TEXT NULL,
  ADD COLUMN IF NOT EXISTS state TEXT NULL,
  ADD COLUMN IF NOT EXISTS district TEXT NULL,
  ADD COLUMN IF NOT EXISTS city TEXT NULL,
  ADD COLUMN IF NOT EXISTS pin_code TEXT NULL,
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'VERIFIED';

DO $$ BEGIN
  ALTER TABLE organizations ADD CONSTRAINT organizations_verification_status_chk
    CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE stations
  ADD COLUMN IF NOT EXISTS state TEXT NULL,
  ADD COLUMN IF NOT EXISTS district TEXT NULL,
  ADD COLUMN IF NOT EXISTS city TEXT NULL,
  ADD COLUMN IF NOT EXISTS gps_coordinates TEXT NULL,
  ADD COLUMN IF NOT EXISTS owner_name TEXT NULL,
  ADD COLUMN IF NOT EXISTS manager_name TEXT NULL;

-- 3. Tamper-resistant Audit Log hardening
ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS prev_hash TEXT NULL,
  ADD COLUMN IF NOT EXISTS entry_hash TEXT NULL,
  ADD COLUMN IF NOT EXISTS result TEXT NOT NULL DEFAULT 'SUCCESS',
  ADD COLUMN IF NOT EXISTS approval_reference TEXT NULL;

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'FUELVERSE audit_logs is immutable and tamper-resistant; % operations are prohibited.', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_logs_no_update ON audit_logs;
CREATE TRIGGER audit_logs_no_update
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- 4. Super Admin: Subscriptions, Billing, Invoices, Refunds
CREATE TABLE IF NOT EXISTS subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT NULL,
  monthly_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  quarterly_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  annual_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  trial_days INTEGER NOT NULL DEFAULT 14,
  max_stations INTEGER NOT NULL DEFAULT 5,
  max_users INTEGER NOT NULL DEFAULT 25,
  storage_limit_mb INTEGER NOT NULL DEFAULT 2048,
  api_limit_monthly INTEGER NOT NULL DEFAULT 100000,
  modules JSONB NOT NULL DEFAULT '[]'::JSONB,
  support_level TEXT NOT NULL DEFAULT 'STANDARD',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organization_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  plan_id UUID NOT NULL REFERENCES subscription_plans(id),
  billing_cycle TEXT NOT NULL DEFAULT 'MONTHLY' CHECK (billing_cycle IN ('MONTHLY', 'QUARTERLY', 'ANNUAL')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('TRIAL', 'ACTIVE', 'EXPIRED', 'CANCELLED', 'PAUSED')),
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  trial_ends_at TIMESTAMPTZ NULL,
  current_period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  current_period_end TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  auto_renew BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS org_subscriptions_org_idx ON organization_subscriptions(organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS billing_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  subscription_id UUID NULL REFERENCES organization_subscriptions(id),
  transaction_ref TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'INR',
  payment_method TEXT NOT NULL DEFAULT 'UPI' CHECK (payment_method IN ('UPI', 'CREDIT_CARD', 'DEBIT_CARD', 'NET_BANKING', 'WALLET', 'BANK_TRANSFER')),
  gateway TEXT NOT NULL DEFAULT 'RPAY',
  gateway_reference TEXT NULL,
  status TEXT NOT NULL DEFAULT 'SUCCESS' CHECK (status IN ('SUCCESS', 'FAILED', 'PENDING', 'REFUNDED')),
  paid_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS billing_payments_org_idx ON billing_payments(organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS refund_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES billing_payments(id),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  amount NUMERIC(12, 2) NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'PROCESSED')),
  requested_by UUID NULL REFERENCES users(id),
  approved_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ NULL
);

-- 5. Super Admin: Modules, Feature Flags, Support, Onboarding, Announcements, Settings, CMS, Help, Recovery
CREATE TABLE IF NOT EXISTS platform_modules (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '1.0.0',
  is_globally_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  dependencies JSONB NOT NULL DEFAULT '[]'::JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO platform_modules (key, name, category, description, version, is_globally_enabled, dependencies) VALUES
  ('fuel_operations', 'Fuel Operations', 'Core Forecourt', 'Dispenser, nozzle and daily pump sales control', '1.0.0', TRUE, '[]'::jsonb),
  ('tank_management', 'Tank Management', 'Core Forecourt', 'Underground storage tank dip, density and reconciliation', '1.0.0', TRUE, '["fuel_operations"]'::jsonb),
  ('inventory_management', 'Inventory Management', 'Operations', 'Lubricants, additives and station stock management', '1.0.0', TRUE, '[]'::jsonb),
  ('shift_management', 'Shift Management', 'Operations', 'Shift handovers, totalizer checks and cash/UPI settlement', '1.0.0', TRUE, '["fuel_operations"]'::jsonb),
  ('finance_accounting', 'Finance & Accounting', 'ERP', 'Cash book, bank book, GST registers and ledgers', '1.0.0', TRUE, '["shift_management"]'::jsonb),
  ('hr_management', 'HR Management', 'Workforce', 'Staff attendance, shift rosters and payroll summaries', '1.0.0', TRUE, '[]'::jsonb),
  ('fleet_management', 'Fleet Management', 'B2B', 'Transporter credit accounts, vehicles and digital slips', '1.0.0', TRUE, '["finance_accounting"]'::jsonb),
  ('customer_crm', 'Customer CRM', 'Engagement', 'Loyalty points, digital receipts and customer offers', '1.0.0', TRUE, '["fuel_operations"]'::jsonb),
  ('ai_bi', 'AI & Business Intelligence', 'Intelligence', 'Morning Brief, forecasting and anomaly insights', '1.0.0', TRUE, '["fuel_operations","finance_accounting"]'::jsonb),
  ('security_audit', 'Security & Audit', 'Governance', 'Role access audit, session security and compliance logs', '1.0.0', TRUE, '[]'::jsonb),
  ('maintenance_safety', 'Maintenance & Safety', 'Compliance', 'Pump calibration, fire safety checklists and equipment logs', '1.0.0', TRUE, '[]'::jsonb),
  ('supplier_management', 'Supplier Management', 'Procurement', 'OMC indent tracking, tanker unloading and vendor invoices', '1.0.0', TRUE, '["tank_management"]'::jsonb),
  ('document_management', 'Document Management', 'Storage', 'Cloud document vault for licences, invoices and evidence', '1.0.0', TRUE, '[]'::jsonb),
  ('exception_centre', 'Exception Centre', 'Control', 'Variance detection, stock loss alerts and exception resolution', '1.0.0', TRUE, '["tank_management","shift_management"]'::jsonb),
  ('reporting_analytics', 'Reporting & Analytics', 'Intelligence', 'Scheduled PDF/CSV/Excel station and platform reports', '1.0.0', TRUE, '[]'::jsonb)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS organization_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  module_key TEXT NOT NULL REFERENCES platform_modules(key),
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  usage_limit INTEGER NULL,
  updated_by UUID NULL REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, module_key)
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code TEXT NOT NULL UNIQUE,
  organization_id UUID NULL REFERENCES organizations(id),
  user_id UUID NULL REFERENCES users(id),
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'TECHNICAL',
  priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'PENDING_RESPONSE', 'RESOLVED', 'CLOSED')),
  assigned_admin_id UUID NULL REFERENCES users(id),
  internal_notes TEXT NULL,
  resolution_notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS support_ticket_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  sender_user_id UUID NULL REFERENCES users(id),
  sender_name TEXT NOT NULL,
  body TEXT NOT NULL,
  is_internal BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS onboarding_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_name TEXT NOT NULL,
  legal_name TEXT NULL,
  gstin TEXT NULL,
  owner_name TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  owner_phone TEXT NULL,
  state TEXT NULL,
  city TEXT NULL,
  station_count INTEGER NOT NULL DEFAULT 1,
  requested_plan_id UUID NULL REFERENCES subscription_plans(id),
  checklist JSONB NOT NULL DEFAULT '{"kyc":false,"gst":false,"station":false,"plan":false}'::JSONB,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'IN_REVIEW', 'DOCS_REQUESTED', 'APPROVED', 'REJECTED')),
  reviewer_notes TEXT NULL,
  created_organization_id UUID NULL REFERENCES organizations(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'FEATURE',
  target_roles JSONB NOT NULL DEFAULT '["ALL"]'::JSONB,
  target_plans JSONB NOT NULL DEFAULT '["ALL"]'::JSONB,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('DRAFT', 'SCHEDULED', 'ACTIVE', 'EXPIRED')),
  publish_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NULL,
  created_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id UUID NULL REFERENCES users(id),
  organization_id UUID NULL REFERENCES organizations(id),
  channel TEXT NOT NULL DEFAULT 'IN_APP' CHECK (channel IN ('IN_APP', 'EMAIL', 'SMS', 'WHATSAPP')),
  category TEXT NOT NULL DEFAULT 'SYSTEM',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  delivery_status TEXT NOT NULL DEFAULT 'DELIVERED' CHECK (delivery_status IN ('QUEUED', 'SENT', 'DELIVERED', 'FAILED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS feature_flags (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  rollout_percentage INTEGER NOT NULL DEFAULT 100 CHECK (rollout_percentage >= 0 AND rollout_percentage <= 100),
  scope_type TEXT NOT NULL DEFAULT 'GLOBAL' CHECK (scope_type IN ('GLOBAL', 'PLAN', 'ORGANIZATION', 'REGION')),
  target_ids JSONB NOT NULL DEFAULT '[]'::JSONB,
  updated_by UUID NULL REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO feature_flags (key, name, description, is_enabled, rollout_percentage, scope_type) VALUES
  ('firebase_email_verification', 'Firebase Email Verification', 'Require and allow Firebase email verification workflows across workspaces', TRUE, 100, 'GLOBAL'),
  ('rpay_checkout', 'R-Pay Billing Gateway', 'Enable R-Pay UPI and card checkout in billing & subscriptions', TRUE, 100, 'GLOBAL'),
  ('ai_morning_brief', 'AI Morning Brief Beta', 'Enable automated daily station health summaries', FALSE, 25, 'PLAN'),
  ('maintenance_mode', 'Platform Maintenance Mode', 'Temporarily restrict non-admin logins during maintenance windows', FALSE, 100, 'GLOBAL')
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  value JSONB NOT NULL,
  updated_by UUID NULL REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO platform_settings (key, category, value) VALUES
  ('general', 'GENERAL', '{"platformName":"FUELVERSE","tagline":"Fuel Retail Operating System","defaultLanguage":"en","timezone":"Asia/Kolkata","dateFormat":"DD/MM/YYYY","currency":"INR","defaultCountry":"India","maintenanceMode":false}'::jsonb),
  ('security_policy', 'SECURITY', '{"passwordMinLength":12,"sessionExpiryHours":8,"maxFailedLoginAttempts":5,"enforceMfaForAdmins":true,"ipAllowlistEnabled":false,"ipAllowlist":[]}'::jsonb),
  ('email_config', 'EMAIL', '{"provider":"Firebase Authentication & SMTP","senderName":"FUELVERSE Platform","senderEmail":"noreply@fuelverse.in","smtpConfigured":false}'::jsonb),
  ('data_policy', 'DATA', '{"auditRetentionDays":365,"backupFrequency":"DAILY","softDeleteGraceDays":30}'::jsonb)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS platform_integrations (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  provider TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'NOT_CONFIGURED' CHECK (status IN ('CONNECTED', 'NOT_CONFIGURED', 'DEGRADED')),
  config_public JSONB NOT NULL DEFAULT '{}'::JSONB,
  has_secret BOOLEAN NOT NULL DEFAULT FALSE,
  last_checked_at TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO platform_integrations (key, name, category, provider, status, config_public, has_secret) VALUES
  ('rpay', 'R-Pay Payment Gateway', 'Payment', 'R-Pay', 'NOT_CONFIGURED', '{"mode":"test","webhookPath":"/api/webhooks/rpay"}'::jsonb, FALSE),
  ('firebase_auth', 'Firebase Authentication', 'Identity & Email', 'Google Firebase', 'CONNECTED', '{"features":["email_verification","password_reset","email_change","google_oauth"]}'::jsonb, TRUE),
  ('firebase_storage', 'Firebase Storage Vault', 'Cloud Storage', 'Google Firebase', 'CONNECTED', '{"maxFileMb":10}'::jsonb, TRUE),
  ('sms_gateway', 'SMS Notification Provider', 'Messaging', 'MSG91 / Twilio', 'NOT_CONFIGURED', '{}'::jsonb, FALSE),
  ('whatsapp_business', 'WhatsApp Business API', 'Messaging', 'Meta Cloud API', 'NOT_CONFIGURED', '{}'::jsonb, FALSE)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS cms_pages (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  section_type TEXT NOT NULL DEFAULT 'PAGE',
  content JSONB NOT NULL DEFAULT '{}'::JSONB,
  seo_title TEXT NULL,
  seo_description TEXT NULL,
  status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('PUBLISHED', 'DRAFT')),
  updated_by UUID NULL REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO cms_pages (slug, title, section_type, content, seo_title, seo_description, status) VALUES
  ('home', 'Homepage Content', 'LANDING', '{"headline":"Every station. One clear view.","subheadline":"Enterprise operating system for modern petrol pumps and multi-outlet fuel businesses."}'::jsonb, 'FUELVERSE — Fuel Retail OS', 'Enterprise petrol pump management platform', 'PUBLISHED'),
  ('pricing', 'Pricing Page', 'MARKETING', '{"currency":"INR","billingCycles":["Monthly","Quarterly","Annual"]}'::jsonb, 'FUELVERSE Pricing', 'Transparent SaaS plans for fuel stations', 'PUBLISHED'),
  ('privacy-policy', 'Privacy Policy', 'LEGAL', '{"lastUpdated":"2026-12-01","summary":"Tenant-isolated operational and identity data protection policy."}'::jsonb, 'Privacy Policy — FUELVERSE', 'Data privacy policy', 'PUBLISHED'),
  ('terms', 'Terms & Conditions', 'LEGAL', '{"lastUpdated":"2026-12-01","summary":"Enterprise SaaS terms of service for registered fuel retail organisations."}'::jsonb, 'Terms of Service — FUELVERSE', 'Terms and conditions', 'PUBLISHED')
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS help_articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  audience TEXT NOT NULL DEFAULT 'OWNER' CHECK (audience IN ('USER', 'ADMIN', 'OWNER', 'MANAGER', 'ALL')),
  category TEXT NOT NULL DEFAULT 'GUIDE',
  summary TEXT NOT NULL,
  body TEXT NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO help_articles (slug, title, audience, category, summary, body) VALUES
  ('onboarding-checklist', 'Station Onboarding & Document Verification Guide', 'OWNER', 'GUIDE', 'Step-by-step checklist for registering a fuel retail organisation and verifying station documents.', '1. Register organisation legal name and GSTIN. 2. Verify owner email via Firebase Authentication. 3. Add primary station details and upload licences to Document Vault.'),
  ('admin-permissions-matrix', 'Configuring Granular Admin Scopes & Permissions', 'ADMIN', 'POLICY', 'How Super Admins delegate scoped organisation and station access to Admins.', 'Admins operate strictly within assigned organisation and station scopes and cannot elevate their own permissions or access technical infrastructure.')
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS data_recovery_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NULL REFERENCES organizations(id),
  request_type TEXT NOT NULL CHECK (request_type IN ('BACKUP', 'RESTORE', 'EXPORT')),
  requested_by UUID NULL REFERENCES users(id),
  approved_by UUID NULL REFERENCES users(id),
  executed_by UUID NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'EXECUTED', 'REJECTED')),
  reason TEXT NOT NULL,
  target_point TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Developer Command Centre Tables
CREATE TABLE IF NOT EXISTS developer_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'SEV3' CHECK (severity IN ('SEV1', 'SEV2', 'SEV3', 'SEV4')),
  service_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'INVESTIGATING', 'MITIGATED', 'RESOLVED')),
  assigned_to UUID NULL REFERENCES users(id),
  root_cause TEXT NULL,
  timeline JSONB NOT NULL DEFAULT '[]'::JSONB,
  created_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS system_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  alert_key TEXT NOT NULL,
  title TEXT NOT NULL,
  source TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'WARNING' CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
  threshold_rule TEXT NULL,
  current_value TEXT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED')),
  acknowledged_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS system_error_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL DEFAULT 'API',
  severity TEXT NOT NULL DEFAULT 'ERROR' CHECK (severity IN ('WARN', 'ERROR', 'FATAL')),
  error_code TEXT NULL,
  message TEXT NOT NULL,
  stack_trace TEXT NULL,
  endpoint TEXT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'ACKNOWLEDGED', 'RESOLVED')),
  assigned_to UUID NULL REFERENCES users(id),
  occurrence_count INTEGER NOT NULL DEFAULT 1,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS system_error_logs_created_idx ON system_error_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS api_request_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  latency_ms INTEGER NOT NULL,
  user_id UUID NULL REFERENCES users(id),
  ip_address INET NULL,
  error_message TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS api_request_logs_created_idx ON api_request_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS engine_configs (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  engine_type TEXT NOT NULL,
  health_url TEXT NULL,
  version TEXT NOT NULL DEFAULT '1.0.0',
  dependencies JSONB NOT NULL DEFAULT '[]'::JSONB,
  config_public JSONB NOT NULL DEFAULT '{}'::JSONB,
  status_override TEXT NOT NULL DEFAULT 'AUTO' CHECK (status_override IN ('AUTO', 'MAINTENANCE', 'STOPPED')),
  updated_by UUID NULL REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO engine_configs (key, label, engine_type, version, dependencies, config_public) VALUES
  ('node', 'Node.js / NestJS API Engine', 'NODEJS', '22.x / NestJS 12', '["postgresql","firebase-auth","firestore","redis"]'::jsonb, '{"port":4000,"prefix":"/api","rateLimitMode":"strict"}'::jsonb),
  ('python', 'Python Analytics Engine', 'PYTHON', '3.12', '["postgresql","node"]'::jsonb, '{"envVar":"PYTHON_ENGINE_HEALTH_URL","role":"Analytics, forecasting & ML pipelines"}'::jsonb),
  ('native', 'C/C++ Native Processing Engine', 'CPP_NATIVE', 'C++20', '["node"]'::jsonb, '{"envVar":"NATIVE_ENGINE_HEALTH_URL","role":"High-throughput forecourt hardware & telemetry processing"}'::jsonb),
  ('java', 'Java Enterprise Hub', 'JAVA', 'JDK 21', '["postgresql","node"]'::jsonb, '{"envVar":"JAVA_ENGINE_HEALTH_URL","role":"Enterprise ledger batching & ERP connectors"}'::jsonb),
  ('automation', 'Automation & Cron Engine', 'AUTOMATION', '1.0.0', '["postgresql","node","firebase-rtdb"]'::jsonb, '{"envVar":"AUTOMATION_ENGINE_HEALTH_URL","role":"Scheduled jobs, alerts & queue workers"}'::jsonb),
  ('redis', 'Redis Cache & Queue Broker', 'REDIS', '7.x', '[]'::jsonb, '{"envVar":"REDIS_URL","role":"Distributed rate limiting & job queue"}'::jsonb)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS environment_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  env_name TEXT NOT NULL CHECK (env_name IN ('DEVELOPMENT', 'TESTING', 'STAGING', 'PRODUCTION')),
  config_key TEXT NOT NULL,
  config_value TEXT NOT NULL,
  is_secret BOOLEAN NOT NULL DEFAULT FALSE,
  service_scope TEXT NOT NULL DEFAULT 'API',
  validation_status TEXT NOT NULL DEFAULT 'VALID' CHECK (validation_status IN ('VALID', 'WARNING', 'MISSING')),
  updated_by UUID NULL REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (env_name, config_key)
);

CREATE TABLE IF NOT EXISTS automation_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  schedule_cron TEXT NOT NULL,
  queue_name TEXT NOT NULL DEFAULT 'default',
  priority INTEGER NOT NULL DEFAULT 5,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_run_at TIMESTAMPTZ NULL,
  last_status TEXT NOT NULL DEFAULT 'IDLE' CHECK (last_status IN ('IDLE', 'RUNNING', 'SUCCESS', 'FAILED')),
  description TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO automation_jobs (job_key, name, schedule_cron, queue_name, priority, is_enabled, description) VALUES
  ('health_probe_sweep', 'Engine & Database Health Sweep', '*/5 * * * *', 'monitoring', 1, TRUE, 'Probes PostgreSQL, Firebase services, and configured external engine endpoints.'),
  ('backup_integrity_check', 'Backup Checksum Verification', '0 2 * * *', 'recovery', 2, TRUE, 'Verifies registered PostgreSQL backup snapshots and recovery points.'),
  ('expired_session_cleanup', 'Session & Token Hygiene Sweep', '0 * * * *', 'security', 3, TRUE, 'Marks expired sessions inactive and summarizes failed login spikes.'),
  ('subscription_renewal_scan', 'Subscription Expiry & Trial Scanner', '0 6 * * *', 'billing', 4, TRUE, 'Flags expiring trials and upcoming organisation subscription renewals.')
ON CONFLICT (job_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS automation_job_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES automation_jobs(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('RUNNING', 'SUCCESS', 'FAILED')),
  duration_ms INTEGER NULL,
  output_summary TEXT NULL,
  error_detail TEXT NULL,
  triggered_by UUID NULL REFERENCES users(id),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS deployment_releases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version TEXT NOT NULL,
  environment TEXT NOT NULL CHECK (environment IN ('STAGING', 'PRODUCTION')),
  git_branch TEXT NOT NULL DEFAULT 'main',
  commit_sha TEXT NULL,
  release_notes TEXT NULL,
  approval_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  approved_by UUID NULL REFERENCES users(id),
  backup_verified BOOLEAN NOT NULL DEFAULT FALSE,
  rollback_version TEXT NULL,
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'DEPLOYING', 'LIVE', 'ROLLED_BACK', 'FAILED')),
  deployed_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deployed_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS backup_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_type TEXT NOT NULL CHECK (backup_type IN ('POSTGRES_FULL', 'CONFIG_SNAPSHOT', 'SCHEMA_DUMP')),
  storage_location TEXT NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  checksum TEXT NULL,
  verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED' CHECK (verification_status IN ('UNVERIFIED', 'VERIFIED', 'FAILED')),
  recovery_point TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  token_jti TEXT NOT NULL,
  ip_address INET NULL,
  user_agent TEXT NULL,
  device_label TEXT NULL,
  is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS user_sessions_user_idx ON user_sessions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS developer_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id),
  theme_accent TEXT NOT NULL DEFAULT 'cyan',
  refresh_interval_sec INTEGER NOT NULL DEFAULT 15,
  default_environment TEXT NOT NULL DEFAULT 'PRODUCTION',
  sidebar_collapsed BOOLEAN NOT NULL DEFAULT FALSE,
  compact_telemetry BOOLEAN NOT NULL DEFAULT FALSE,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  language TEXT NOT NULL DEFAULT 'en',
  session_timeout_min INTEGER NOT NULL DEFAULT 480,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
