-- FUELVERSE Developer Command Centre v2 (Additive Enterprise Engineering & AI Ops Schema)
-- Run via: npm run db:migrate -w @fuelverse/api

CREATE TABLE IF NOT EXISTS developer_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('DEVELOPMENT', 'CLOUD_INFRA', 'OBSERVABILITY', 'DATABASE', 'BUSINESS')),
  provider TEXT NOT NULL,
  endpoint_url TEXT NULL,
  webhook_url TEXT NULL,
  auth_mode TEXT NOT NULL DEFAULT 'API_KEY',
  version TEXT NOT NULL DEFAULT '1.0.0',
  status TEXT NOT NULL DEFAULT 'NOT_CONFIGURED' CHECK (status IN ('CONNECTED', 'NOT_CONFIGURED', 'DEGRADED', 'UNAVAILABLE')),
  has_secret BOOLEAN NOT NULL DEFAULT FALSE,
  secret_fingerprint TEXT NULL,
  config_public JSONB NOT NULL DEFAULT '{}'::JSONB,
  retry_config JSONB NOT NULL DEFAULT '{"maxRetries":3,"backoffMs":1000}'::JSONB,
  last_checked_at TIMESTAMPTZ NULL,
  last_latency_ms INTEGER NULL,
  updated_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO developer_integrations (key, name, category, provider, auth_mode, version, status, has_secret, config_public) VALUES
  ('github', 'GitHub Repository & Actions', 'DEVELOPMENT', 'GitHub', 'PAT / OAuth App', 'v3 REST', 'NOT_CONFIGURED', FALSE, '{"repo":"fuelverse/phase1","branchProtection":true}'::jsonb),
  ('gitlab', 'GitLab CI & Repositories', 'DEVELOPMENT', 'GitLab', 'Project Token', 'v4', 'NOT_CONFIGURED', FALSE, '{"pipelines":"optional"}'::jsonb),
  ('bitbucket', 'Bitbucket Pipelines', 'DEVELOPMENT', 'Atlassian', 'App Password', '2.0', 'NOT_CONFIGURED', FALSE, '{}'::jsonb),
  ('docker', 'Docker Engine & Compose', 'CLOUD_INFRA', 'Docker', 'Local Socket / CLI', '29.x', 'CONNECTED', FALSE, '{"container":"fuelverse-postgres","port":5432}'::jsonb),
  ('kubernetes', 'Kubernetes Control Plane', 'CLOUD_INFRA', 'CNCF K8s', 'Kubeconfig', '1.31', 'NOT_CONFIGURED', FALSE, '{"mode":"optional-when-scaled"}'::jsonb),
  ('aws', 'AWS Cloud Infrastructure', 'CLOUD_INFRA', 'Amazon Web Services', 'IAM Role', 'v2', 'NOT_CONFIGURED', FALSE, '{}'::jsonb),
  ('gcp', 'Google Cloud Platform', 'CLOUD_INFRA', 'Google Cloud', 'Service Account', 'v1', 'NOT_CONFIGURED', FALSE, '{"project":"fuelverse-ccc99"}'::jsonb),
  ('azure', 'Microsoft Azure', 'CLOUD_INFRA', 'Microsoft Azure', 'Managed Identity', 'v1', 'NOT_CONFIGURED', FALSE, '{}'::jsonb),
  ('opentelemetry', 'OpenTelemetry Collector', 'OBSERVABILITY', 'OpenTelemetry', 'OTLP/HTTP', '1.x', 'NOT_CONFIGURED', FALSE, '{"protocol":"otlp-http","tracing":"ready"}'::jsonb),
  ('prometheus', 'Prometheus Metrics Scraper', 'OBSERVABILITY', 'Prometheus', 'Bearer / Scrape', '2.x', 'NOT_CONFIGURED', FALSE, '{"scrapePath":"/api/developer/overview"}'::jsonb),
  ('grafana', 'Grafana Dashboards', 'OBSERVABILITY', 'Grafana', 'Service Token', '11.x', 'NOT_CONFIGURED', FALSE, '{}'::jsonb),
  ('sentry', 'Sentry Error Tracking', 'OBSERVABILITY', 'Sentry', 'DSN Secret', 'SDK v8', 'NOT_CONFIGURED', FALSE, '{}'::jsonb),
  ('elastic', 'Elastic Stack (ELK)', 'OBSERVABILITY', 'Elastic', 'API Key', '8.x', 'NOT_CONFIGURED', FALSE, '{}'::jsonb),
  ('postgresql', 'PostgreSQL Primary Cluster', 'DATABASE', 'PostgreSQL 17', 'Connection URI', '17.x', 'CONNECTED', TRUE, '{"port":5432,"database":"fuelverse"}'::jsonb),
  ('redis', 'Redis Cache & Queue Broker', 'DATABASE', 'Redis', 'URI Secret', '7.x', 'NOT_CONFIGURED', FALSE, '{"envVar":"REDIS_URL"}'::jsonb),
  ('firebase_ecosystem', 'Firebase Auth / Firestore / RTDB / Storage', 'DATABASE', 'Google Firebase', 'Service Account', 'Admin 14', 'CONNECTED', TRUE, '{"project":"fuelverse-ccc99"}'::jsonb),
  ('rpay_gateway', 'Payment Gateway API (R-Pay)', 'BUSINESS', 'R-Pay', 'Webhook + HMAC', 'v2', 'NOT_CONFIGURED', FALSE, '{"mode":"sandbox"}'::jsonb),
  ('messaging_sms_wa', 'SMS & WhatsApp Business API', 'BUSINESS', 'Meta / MSG91', 'Bearer Token', 'v18', 'NOT_CONFIGURED', FALSE, '{}'::jsonb),
  ('dispenser_tank_bridge', 'Approved Dispenser & Tank Hardware Bridge', 'BUSINESS', 'Forecourt Edge', 'mTLS / Local IPC', '1.0', 'NOT_CONFIGURED', FALSE, '{"engine":"native-cpp"}'::jsonb)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS developer_integration_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_key TEXT NOT NULL REFERENCES developer_integrations(key) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('SUCCESS', 'FAILED', 'WARN')),
  latency_ms INTEGER NULL,
  detail TEXT NOT NULL,
  actor_id UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS dev_integration_logs_idx ON developer_integration_logs(integration_key, created_at DESC);

CREATE TABLE IF NOT EXISTS developer_workflows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  trigger_type TEXT NOT NULL DEFAULT 'MANUAL',
  blocks JSONB NOT NULL DEFAULT '[]'::JSONB,
  self_healing_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  requires_approval BOOLEAN NOT NULL DEFAULT TRUE,
  max_retries INTEGER NOT NULL DEFAULT 3 CHECK (max_retries >= 0 AND max_retries <= 5),
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_run_at TIMESTAMPTZ NULL,
  last_status TEXT NOT NULL DEFAULT 'IDLE' CHECK (last_status IN ('IDLE', 'PENDING_APPROVAL', 'RUNNING', 'SUCCESS', 'FAILED')),
  created_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO developer_workflows (workflow_key, name, description, trigger_type, blocks, self_healing_enabled, requires_approval, max_retries, is_enabled) VALUES
  (
    'api_latency_self_heal_advisor',
    'API Latency Spike Diagnosis & Safe Escalation',
    'Monitors P95 latency, probes PostgreSQL pool saturation, creates an incident if needed, and requests approval before any service signal.',
    'THRESHOLD',
    '[{"id":"b1","type":"TRIGGER","label":"P95 Latency > 400ms"},{"id":"b2","type":"CONDITION","label":"Error rate > 2% or Pool > 80%"},{"id":"b3","type":"DATABASE_EVENT","label":"Sample pg_stat_activity"},{"id":"b4","type":"APPROVAL","label":"Developer approval required for restart"},{"id":"b5","type":"NOTIFICATION","label":"Alert on-call engineering"},{"id":"b6","type":"WORKFLOW_END","label":"Complete & log audit"}]'::jsonb,
    TRUE, TRUE, 2, TRUE
  ),
  (
    'nightly_backup_and_dr_verify',
    'Backup Integrity & Checksum Verification',
    'Runs scheduled PostgreSQL metadata snapshot verification and escalates if checksum verification fails.',
    'SCHEDULE',
    '[{"id":"b1","type":"TRIGGER","label":"Daily 02:00 IST"},{"id":"b2","type":"ACTION","label":"Verify backup SHA-256 checksums"},{"id":"b3","type":"RETRY","label":"Retry verification up to 3x"},{"id":"b4","type":"ERROR_HANDLER","label":"Open SEV2 Incident on failure"},{"id":"b5","type":"WORKFLOW_END","label":"Record compliance evidence"}]'::jsonb,
    FALSE, FALSE, 3, TRUE
  )
ON CONFLICT (workflow_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS developer_workflow_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES developer_workflows(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('PENDING_APPROVAL', 'RUNNING', 'SUCCESS', 'FAILED')),
  step_trace JSONB NOT NULL DEFAULT '[]'::JSONB,
  duration_ms INTEGER NULL,
  triggered_by UUID NULL REFERENCES users(id),
  approved_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS developer_event_streams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL UNIQUE,
  producer_service TEXT NOT NULL,
  consumer_services JSONB NOT NULL DEFAULT '[]'::JSONB,
  schema_version TEXT NOT NULL DEFAULT '1.0.0',
  schema_definition JSONB NOT NULL DEFAULT '{}'::JSONB,
  queue_name TEXT NOT NULL DEFAULT 'fuelverse.events',
  ordering_guarantee TEXT NOT NULL DEFAULT 'PARTITION_KEY',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO developer_event_streams (event_type, producer_service, consumer_services, schema_version, schema_definition, queue_name) VALUES
  ('fuel.telemetry.ingested', 'node-api', '["native-cpp","python-analytics"]'::jsonb, '1.0.0', '{"required":["stationId","nozzleId","liters","timestamp"]}'::jsonb, 'telemetry.flow'),
  ('ledger.batch.settlement', 'node-api', '["java-hub","postgresql"]'::jsonb, '1.2.0', '{"required":["organizationId","batchDate","checksum"]}'::jsonb, 'ledger.settlement'),
  ('anomaly.score.computed', 'python-analytics', '["node-api","ai-copilot"]'::jsonb, '1.0.0', '{"required":["metricKey","zScore","confidence"]}'::jsonb, 'ai.anomalies')
ON CONFLICT (event_type) DO NOTHING;

CREATE TABLE IF NOT EXISTS developer_event_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  correlation_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  producer_service TEXT NOT NULL,
  consumer_service TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('DELIVERED', 'PENDING', 'FAILED', 'DEAD_LETTER', 'REPLAYED')),
  retry_count INTEGER NOT NULL DEFAULT 0,
  payload_redacted JSONB NOT NULL DEFAULT '{}'::JSONB,
  error_detail TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS dev_event_logs_corr_idx ON developer_event_logs(correlation_id, created_at DESC);

CREATE TABLE IF NOT EXISTS developer_devsecops_scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_type TEXT NOT NULL CHECK (scan_type IN ('SAST', 'DAST', 'SCA', 'SECRET_SCAN', 'CONTAINER', 'SBOM', 'CERTIFICATES')),
  target_scope TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PASS', 'WARN', 'FAIL')),
  critical_count INTEGER NOT NULL DEFAULT 0,
  high_count INTEGER NOT NULL DEFAULT 0,
  medium_count INTEGER NOT NULL DEFAULT 0,
  low_count INTEGER NOT NULL DEFAULT 0,
  findings JSONB NOT NULL DEFAULT '[]'::JSONB,
  triggered_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS developer_security_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  category TEXT NOT NULL DEFAULT 'APPLICATION',
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'INVESTIGATING', 'REMEDIATING', 'APPROVED', 'RESOLVED')),
  remediation_plan TEXT NULL,
  resolution_report TEXT NULL,
  timeline JSONB NOT NULL DEFAULT '[]'::JSONB,
  assigned_to UUID NULL REFERENCES users(id),
  approved_by UUID NULL REFERENCES users(id),
  created_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS developer_test_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  suite_name TEXT NOT NULL,
  suite_type TEXT NOT NULL CHECK (suite_type IN ('UNIT', 'INTEGRATION', 'E2E', 'CONTRACT', 'SECURITY')),
  status TEXT NOT NULL CHECK (status IN ('PASSED', 'FAILED', 'PARTIAL')),
  total_cases INTEGER NOT NULL DEFAULT 0,
  passed_cases INTEGER NOT NULL DEFAULT 0,
  failed_cases INTEGER NOT NULL DEFAULT 0,
  coverage_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  summary TEXT NULL,
  triggered_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS developer_copilot_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  mode TEXT NOT NULL CHECK (mode IN ('EXPLAIN', 'DIAGNOSE', 'ANALYSE', 'RECOMMEND')),
  prompt TEXT NOT NULL,
  answer TEXT NOT NULL,
  confidence_pct INTEGER NOT NULL DEFAULT 85,
  evidence JSONB NOT NULL DEFAULT '{}'::JSONB,
  recommended_actions JSONB NOT NULL DEFAULT '[]'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS developer_slo_targets (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  service_key TEXT NOT NULL,
  target_pct NUMERIC(6, 3) NOT NULL DEFAULT 99.900,
  latency_budget_ms INTEGER NOT NULL DEFAULT 350,
  window_days INTEGER NOT NULL DEFAULT 30,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO developer_slo_targets (key, name, service_key, target_pct, latency_budget_ms, window_days) VALUES
  ('api_availability', 'Core NestJS API Availability', 'node', 99.950, 250, 30),
  ('auth_login_slo', 'Authentication & Session SLO', 'postgresql', 99.900, 300, 30),
  ('engine_analytics_slo', 'Python Analytics Engine SLO', 'python', 99.500, 1200, 30)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS developer_workspace_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  task_type TEXT NOT NULL DEFAULT 'ENGINEERING' CHECK (task_type IN ('ENGINEERING', 'CODE_REVIEW', 'ADR', 'RUNBOOK', 'PATCH')),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'IN_REVIEW', 'DONE')),
  priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  branch_name TEXT NULL,
  notes TEXT NULL,
  assignee_id UUID NULL REFERENCES users(id),
  created_by UUID NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
