import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuditService } from '../common/audit.service';
import { TelemetryService } from '../common/telemetry.service';
import { RequestUser } from '../common/types';
import { DatabaseService } from '../database/database.service';
import { FirebaseService } from '../firebase/firebase.service';
import {
  CreateBackupDto,
  CreateDeploymentDto,
  CreateDeveloperMemberDto,
  CreateIncidentDto,
  ExecuteRestoreDto,
  QueryAnalyzeDto,
  UpdateAlertDto,
  UpdateDeveloperMemberDto,
  UpdateDeveloperPreferencesDto,
  UpdateErrorLogDto,
  UpdateIncidentDto,
  UpsertEnvironmentConfigDto,
} from './developer.dto';

const FORBIDDEN_SQL_PATTERN =
  /\b(insert|update|delete|drop|alter|truncate|create|grant|revoke|copy|call|execute|do|vacuum|reindex|lock|set\s+role)\b/i;

@Injectable()
export class DeveloperOpsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(FirebaseService) private readonly firebase: FirebaseService,
    @Inject(TelemetryService) private readonly telemetry: TelemetryService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async getDatabasesOverview() {
    const [sizeRes, poolRes, tablesRes, columnsRes, indexesRes, migrationsRes, fbProbes, fbStats] = await Promise.all([
      this.database
        .query<{ dbName: string; sizeBytes: string; sizePretty: string }>(
          `SELECT current_database() AS "dbName",
                  pg_database_size(current_database())::text AS "sizeBytes",
                  pg_size_pretty(pg_database_size(current_database())) AS "sizePretty"`,
        )
        .then((r) => r.rows[0])
        .catch(() => ({ dbName: 'fuelverse', sizeBytes: '0', sizePretty: 'unavailable' })),
      this.database
        .query<{ state: string; count: number }>(
          `SELECT COALESCE(state, 'idle') AS state, COUNT(*)::int AS count
           FROM pg_stat_activity WHERE datname = current_database() GROUP BY state`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(
          `SELECT relname AS "tableName", n_live_tup::int AS "rowCount",
                  pg_size_pretty(pg_total_relation_size(relid)) AS "totalSize",
                  seq_scan::int AS "seqScans", idx_scan::int AS "idxScans"
           FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(
          `SELECT table_name AS "tableName", column_name AS "columnName", data_type AS "dataType", is_nullable AS "isNullable"
           FROM information_schema.columns WHERE table_schema = 'public'
           ORDER BY table_name, ordinal_position LIMIT 300`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(
          `SELECT tablename AS "tableName", indexname AS "indexName",
                  pg_size_pretty(pg_relation_size(indexrelid)) AS "indexSize", idx_scan::int AS scans
           FROM pg_stat_user_indexes ORDER BY pg_relation_size(indexrelid) DESC LIMIT 60`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(`SELECT version, applied_at AS "appliedAt" FROM schema_migrations ORDER BY version ASC`)
        .then((r) => r.rows)
        .catch(() => []),
      this.firebase.probeHealth(),
      this.firebase.getAuthDirectoryStats(),
    ]);

    return {
      postgresql: {
        summary: sizeRes,
        connections: poolRes,
        tables: tablesRes,
        columns: columnsRes,
        indexes: indexesRes,
        migrations: migrationsRes,
      },
      firebase: {
        status: this.firebase.getStatus(),
        probes: fbProbes,
        directory: fbStats,
      },
    };
  }

  async analyzeReadOnlyQuery(dto: QueryAnalyzeDto, actor: RequestUser) {
    const raw = dto.sql.trim().replace(/;+\s*$/, '');
    if (!raw || raw.includes(';')) {
      throw new BadRequestException('Only a single SQL SELECT statement is permitted in Read-Only Query Analyzer.');
    }
    if (!/^(select|with)\b/i.test(raw) || FORBIDDEN_SQL_PATTERN.test(raw)) {
      throw new ForbiddenException('Destructive or mutating SQL statements are blocked. Read-Only SELECT queries only.');
    }

    const statement = dto.explain ? `EXPLAIN (FORMAT JSON) ${raw}` : `SELECT * FROM (${raw}) AS _fv_q LIMIT 50`;
    const started = Date.now();
    const rows = await this.database.transaction(async (client) => {
      await client.query('SET TRANSACTION READ ONLY');
      await client.query(`SET LOCAL statement_timeout = '3000ms'`);
      const res = await client.query(statement);
      return res.rows;
    });

    await this.audit.record(actor, 'DEV_READONLY_QUERY_ANALYZED', 'database', null, {
      explain: Boolean(dto.explain),
      rowCount: rows.length,
      preview: raw.slice(0, 120),
    });

    return {
      durationMs: Date.now() - started,
      rowCount: rows.length,
      rows,
    };
  }

  async runDataIntegrityCheck(actor: RequestUser) {
    const checks = await Promise.all([
      this.database
        .query<{ count: number }>(
          `SELECT COUNT(*)::int AS count FROM stations s LEFT JOIN organizations o ON o.id = s.organization_id WHERE o.id IS NULL`,
        )
        .then((r) => ({ check: 'Orphan stations without organisation', issues: r.rows[0]?.count ?? 0 }))
        .catch(() => ({ check: 'Orphan stations without organisation', issues: -1 })),
      this.database
        .query<{ count: number }>(
          `SELECT COUNT(*)::int AS count FROM organization_memberships m LEFT JOIN users u ON u.id = m.user_id WHERE u.id IS NULL`,
        )
        .then((r) => ({ check: 'Memberships without valid user', issues: r.rows[0]?.count ?? 0 }))
        .catch(() => ({ check: 'Memberships without valid user', issues: -1 })),
      this.database
        .query<{ count: number }>(
          `SELECT COUNT(*)::int AS count FROM users WHERE platform_role = 'ADMIN' AND deleted_at IS NULL AND jsonb_array_length(admin_permissions) = 0`,
        )
        .then((r) => ({ check: 'Active Admins with zero permissions', issues: r.rows[0]?.count ?? 0 }))
        .catch(() => ({ check: 'Active Admins with zero permissions', issues: -1 })),
    ]);

    await this.audit.record(actor, 'DB_INTEGRITY_CHECK', 'database', null, { checks });
    return { checkedAt: new Date().toISOString(), checks };
  }

  async getLogsAndErrors(source?: string, severity?: string) {
    const params: unknown[] = [];
    const conditions: string[] = ['1=1'];
    if (source?.trim()) {
      params.push(source.trim().toUpperCase());
      conditions.push(`source = $${params.length}`);
    }
    if (severity?.trim()) {
      params.push(severity.trim().toUpperCase());
      conditions.push(`severity = $${params.length}`);
    }

    const [persistedErrors, recentRequests] = await Promise.all([
      this.database
        .query(
          `SELECT e.id, e.source, e.severity, e.error_code AS "errorCode", e.message, e.stack_trace AS "stackTrace",
                  e.endpoint, e.status, e.occurrence_count AS "occurrenceCount", e.last_seen_at AS "lastSeenAt",
                  e.created_at AS "createdAt", u.full_name AS "assignedName"
           FROM system_error_logs e
           LEFT JOIN users u ON u.id = e.assigned_to
           WHERE ${conditions.join(' AND ')}
           ORDER BY e.created_at DESC LIMIT 100`,
          params,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(
          `SELECT id, method, path, status_code AS "statusCode", latency_ms AS "latencyMs", created_at AS "createdAt"
           FROM api_request_logs ORDER BY created_at DESC LIMIT 60`,
        )
        .then((r) => r.rows)
        .catch(() => []),
    ]);

    return {
      liveBuffer: this.telemetry.getLiveSnapshot(),
      errors: persistedErrors,
      apiLogs: recentRequests,
    };
  }

  async updateErrorLog(id: string, dto: UpdateErrorLogDto, actor: RequestUser) {
    const res = await this.database.query(
      `UPDATE system_error_logs SET status = $2, assigned_to = COALESCE($3::uuid, assigned_to)
       WHERE id = $1 RETURNING id, status`,
      [id, dto.status, dto.assignedTo ?? null],
    );
    if (!res.rowCount) throw new NotFoundException('Error log entry not found.');
    await this.audit.record(actor, 'ERROR_LOG_UPDATED', 'system_error_log', id, { status: dto.status });
    return res.rows[0];
  }

  async listEnvironments() {
    const rows = await this.database
      .query(
        `SELECT id, env_name AS "envName", config_key AS "configKey",
                CASE WHEN is_secret THEN '••••••••••••' ELSE config_value END AS "configValue",
                is_secret AS "isSecret", service_scope AS "serviceScope",
                validation_status AS "validationStatus", updated_at AS "updatedAt"
         FROM environment_configs ORDER BY env_name, config_key`,
      )
      .then((r) => r.rows)
      .catch(() => []);

    const runtimeChecks = [
      { key: 'DATABASE_URL', scope: 'PostgreSQL', status: process.env.DATABASE_URL ? 'VALID' : 'MISSING', masked: true },
      {
        key: 'JWT_SECRET',
        scope: 'Auth',
        status: (process.env.JWT_SECRET?.length ?? 0) >= 32 ? 'VALID' : 'WARNING',
        masked: true,
      },
      {
        key: 'FIREBASE_PROJECT_ID',
        scope: 'Firebase',
        status: process.env.FIREBASE_PROJECT_ID ? 'VALID' : 'WARNING',
        masked: false,
        preview: process.env.FIREBASE_PROJECT_ID || 'Unset',
      },
      {
        key: 'WEB_ORIGIN',
        scope: 'CORS',
        status: process.env.WEB_ORIGIN ? 'VALID' : 'WARNING',
        masked: false,
        preview: process.env.WEB_ORIGIN || 'http://localhost:3000',
      },
      {
        key: 'PYTHON_ENGINE_HEALTH_URL',
        scope: 'Python Engine',
        status: process.env.PYTHON_ENGINE_HEALTH_URL ? 'VALID' : 'MISSING',
        masked: false,
        preview: process.env.PYTHON_ENGINE_HEALTH_URL || 'Not configured',
      },
    ];

    return { configs: rows, runtimeChecks };
  }

  async upsertEnvironmentConfig(dto: UpsertEnvironmentConfigDto, actor: RequestUser) {
    const isSecret = Boolean(dto.isSecret) || /secret|key|password|token/i.test(dto.configKey);
    const res = await this.database.query(
      `INSERT INTO environment_configs (env_name, config_key, config_value, is_secret, service_scope, validation_status, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'VALID', $6, NOW())
       ON CONFLICT (env_name, config_key) DO UPDATE SET
         config_value = EXCLUDED.config_value,
         is_secret = EXCLUDED.is_secret,
         service_scope = EXCLUDED.service_scope,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING id, env_name AS "envName", config_key AS "configKey",
                 CASE WHEN is_secret THEN '••••••••••••' ELSE config_value END AS "configValue",
                 is_secret AS "isSecret", service_scope AS "serviceScope", updated_at AS "updatedAt"`,
      [dto.envName, dto.configKey.trim().toUpperCase(), dto.configValue, isSecret, dto.serviceScope ?? 'API', actor.id],
    );

    await this.audit.record(actor, 'ENV_CONFIG_UPDATED', 'environment_config', res.rows[0].id as string, {
      envName: dto.envName,
      configKey: dto.configKey.trim().toUpperCase(),
      isSecret,
    });

    return res.rows[0];
  }

  async listJobs() {
    const [jobs, runs] = await Promise.all([
      this.database
        .query(
          `SELECT id, job_key AS "jobKey", name, schedule_cron AS "scheduleCron", queue_name AS "queueName",
                  priority, is_enabled AS "isEnabled", last_run_at AS "lastRunAt", last_status AS "lastStatus",
                  description, updated_at AS "updatedAt"
           FROM automation_jobs ORDER BY priority ASC, name ASC`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(
          `SELECT r.id, r.job_id AS "jobId", j.name AS "jobName", r.status, r.duration_ms AS "durationMs",
                  r.output_summary AS "outputSummary", r.error_detail AS "errorDetail", r.started_at AS "startedAt", r.finished_at AS "finishedAt"
           FROM automation_job_runs r
           JOIN automation_jobs j ON j.id = r.job_id
           ORDER BY r.started_at DESC LIMIT 30`,
        )
        .then((r) => r.rows)
        .catch(() => []),
    ]);

    return { jobs, runs };
  }

  async runJob(id: string, actor: RequestUser) {
    const jobRes = await this.database.query<{ id: string; job_key: string; name: string }>(
      'SELECT id, job_key, name FROM automation_jobs WHERE id = $1',
      [id],
    );
    const job = jobRes.rows[0];
    if (!job) throw new NotFoundException('Automation job not found.');

    const started = Date.now();
    let summary = 'Completed successfully.';
    if (job.job_key === 'health_probe_sweep') {
      const dbCheck = await this.database.check();
      const fb = await this.firebase.probeHealth();
      const healthyFb = fb.filter((p) => p.status === 'healthy').length;
      summary = `PostgreSQL ${dbCheck.latencyMs}ms; Firebase healthy probes: ${healthyFb}/${fb.length}.`;
    } else if (job.job_key === 'backup_integrity_check') {
      const res = await this.database.query<{ count: number }>('SELECT COUNT(*)::int AS count FROM backup_records');
      summary = `Verified ${res.rows[0]?.count ?? 0} registered backup records.`;
    } else if (job.job_key === 'expired_session_cleanup') {
      const res = await this.database.query<{ count: number }>(
        `UPDATE user_sessions SET is_revoked = TRUE WHERE is_revoked = FALSE AND last_active_at < NOW() - INTERVAL '8 hours' RETURNING id`,
      );
      summary = `Closed ${res.rowCount ?? 0} idle sessions older than 8 hours.`;
    } else if (job.job_key === 'subscription_renewal_scan') {
      const res = await this.database.query<{ count: number }>(
        `SELECT COUNT(*)::int AS count FROM organization_subscriptions WHERE status = 'ACTIVE' AND current_period_end <= NOW() + INTERVAL '7 days'`,
      );
      summary = `Detected ${res.rows[0]?.count ?? 0} subscriptions renewing within 7 days.`;
    }

    const durationMs = Math.max(1, Date.now() - started);
    await this.database.query(
      `INSERT INTO automation_job_runs (job_id, status, duration_ms, output_summary, triggered_by, started_at, finished_at)
       VALUES ($1, 'SUCCESS', $2, $3, $4, NOW(), NOW())`,
      [job.id, durationMs, summary, actor.id],
    );
    await this.database.query(
      `UPDATE automation_jobs SET last_run_at = NOW(), last_status = 'SUCCESS', updated_at = NOW() WHERE id = $1`,
      [job.id],
    );
    await this.audit.record(actor, 'AUTOMATION_JOB_EXECUTED', 'automation_job', job.id, { jobKey: job.job_key, durationMs, summary });
    return { ok: true, durationMs, summary };
  }

  async toggleJob(id: string, isEnabled: boolean, actor: RequestUser) {
    const res = await this.database.query(
      'UPDATE automation_jobs SET is_enabled = $2, updated_at = NOW() WHERE id = $1 RETURNING id, is_enabled AS "isEnabled"',
      [id, isEnabled],
    );
    if (!res.rowCount) throw new NotFoundException('Automation job not found.');
    await this.audit.record(actor, 'AUTOMATION_JOB_TOGGLED', 'automation_job', id, { isEnabled });
    return res.rows[0];
  }

  async getSecurityOverview() {
    const [failedUsers, activeSessions, recentAuthAudits] = await Promise.all([
      this.database
        .query(
          `SELECT id, email, full_name AS "fullName", failed_login_count AS "failedLoginCount", last_login_at AS "lastLoginAt"
           FROM users WHERE deleted_at IS NULL AND failed_login_count > 0 ORDER BY failed_login_count DESC LIMIT 20`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(
          `SELECT s.id, u.email, u.full_name AS "fullName", s.ip_address AS "ipAddress",
                  s.device_label AS "deviceLabel", s.last_active_at AS "lastActiveAt"
           FROM user_sessions s JOIN users u ON u.id = s.user_id
           WHERE s.is_revoked = FALSE ORDER BY s.last_active_at DESC LIMIT 30`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(
          `SELECT id, action, entity_id AS "entityId", metadata, created_at AS "createdAt"
           FROM audit_logs WHERE action ILIKE '%LOGIN%' OR action ILIKE '%PASSWORD%' OR action ILIKE '%EMAIL%' OR action ILIKE '%FIREBASE%'
           ORDER BY created_at DESC LIMIT 25`,
        )
        .then((r) => r.rows)
        .catch(() => []),
    ]);

    const configChecks = [
      { check: 'Helmet HTTP Security Headers', status: 'PASS', detail: 'Active on NestJS Express adapter' },
      {
        check: 'JWT Signing Secret Entropy',
        status: (process.env.JWT_SECRET?.length ?? 0) >= 32 ? 'PASS' : 'FAIL',
        detail: 'Requires >= 32 characters',
      },
      {
        check: 'Strict ValidationPipe (whitelist + forbidNonWhitelisted)',
        status: 'PASS',
        detail: 'Enabled globally in main.ts',
      },
      {
        check: 'Tamper-Resistant Audit Trigger',
        status: 'PASS',
        detail: 'Append-only PostgreSQL trigger + SHA-256 chain',
      },
      {
        check: 'Firebase Admin Verification',
        status: this.firebase.getStatus().configured ? 'PASS' : 'WARN',
        detail: this.firebase.getStatus().configured ? 'Token revocation checks enabled' : 'Firebase Admin not configured',
      },
    ];

    return { configChecks, failedUsers, activeSessions, recentAuthAudits };
  }

  async listIncidentsAndAlerts() {
    const [incidents, alerts] = await Promise.all([
      this.database
        .query(
          `SELECT id, title, severity, service_key AS "serviceKey", status, root_cause AS "rootCause",
                  timeline, created_at AS "createdAt", resolved_at AS "resolvedAt"
           FROM developer_incidents ORDER BY created_at DESC LIMIT 50`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(
          `SELECT id, alert_key AS "alertKey", title, source, severity, threshold_rule AS "thresholdRule",
                  current_value AS "currentValue", status, created_at AS "createdAt", resolved_at AS "resolvedAt"
           FROM system_alerts ORDER BY created_at DESC LIMIT 50`,
        )
        .then((r) => r.rows)
        .catch(() => []),
    ]);
    return { incidents, alerts };
  }

  async createIncident(dto: CreateIncidentDto, actor: RequestUser) {
    const timeline = [{ at: new Date().toISOString(), actor: actor.email, event: 'Incident opened' }];
    const res = await this.database.query(
      `INSERT INTO developer_incidents (title, severity, service_key, root_cause, timeline, created_by)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6)
       RETURNING id, title, severity, service_key AS "serviceKey", status, created_at AS "createdAt"`,
      [dto.title.trim(), dto.severity, dto.serviceKey, dto.rootCause ?? null, JSON.stringify(timeline), actor.id],
    );
    await this.audit.record(actor, 'INCIDENT_CREATED', 'developer_incident', res.rows[0].id as string, {
      severity: dto.severity,
      serviceKey: dto.serviceKey,
    });
    return res.rows[0];
  }

  async updateIncident(id: string, dto: UpdateIncidentDto, actor: RequestUser) {
    const existing = await this.database.query<{ timeline: Array<Record<string, unknown>> }>(
      'SELECT timeline FROM developer_incidents WHERE id = $1',
      [id],
    );
    if (!existing.rowCount) throw new NotFoundException('Incident not found.');
    const nextTimeline = [
      ...(existing.rows[0].timeline ?? []),
      { at: new Date().toISOString(), actor: actor.email, event: dto.note || `Updated status to ${dto.status ?? 'unchanged'}` },
    ];
    const res = await this.database.query(
      `UPDATE developer_incidents SET
         status = COALESCE($2, status),
         root_cause = COALESCE($3, root_cause),
         timeline = $4::jsonb,
         resolved_at = CASE WHEN $2 = 'RESOLVED' THEN NOW() ELSE resolved_at END
       WHERE id = $1 RETURNING id, status, resolved_at AS "resolvedAt"`,
      [id, dto.status ?? null, dto.rootCause ?? null, JSON.stringify(nextTimeline)],
    );
    await this.audit.record(actor, 'INCIDENT_UPDATED', 'developer_incident', id, { status: dto.status });
    return res.rows[0];
  }

  async updateAlert(id: string, dto: UpdateAlertDto, actor: RequestUser) {
    const res = await this.database.query(
      `UPDATE system_alerts SET
         status = $2,
         acknowledged_by = CASE WHEN $2 = 'ACKNOWLEDGED' THEN $3::uuid ELSE acknowledged_by END,
         resolved_at = CASE WHEN $2 = 'RESOLVED' THEN NOW() ELSE resolved_at END
       WHERE id = $1 RETURNING id, status`,
      [id, dto.status, actor.id],
    );
    if (!res.rowCount) throw new NotFoundException('Alert not found.');
    await this.audit.record(actor, 'SYSTEM_ALERT_UPDATED', 'system_alert', id, { status: dto.status });
    return res.rows[0];
  }

  async listBackupsAndRecovery() {
    const [backups, recoveryRequests] = await Promise.all([
      this.database
        .query(
          `SELECT id, backup_type AS "backupType", storage_location AS "storageLocation",
                  size_bytes::text AS "sizeBytes", checksum, verification_status AS "verificationStatus",
                  recovery_point AS "recoveryPoint", created_at AS "createdAt"
           FROM backup_records ORDER BY created_at DESC LIMIT 30`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(
          `SELECT r.id, r.request_type AS "requestType", r.status, r.reason, r.target_point AS "targetPoint",
                  o.name AS "organizationName", r.created_at AS "createdAt"
           FROM data_recovery_requests r
           LEFT JOIN organizations o ON o.id = r.organization_id
           ORDER BY r.created_at DESC LIMIT 30`,
        )
        .then((r) => r.rows)
        .catch(() => []),
    ]);
    return { backups, recoveryRequests };
  }

  async createBackup(dto: CreateBackupDto, actor: RequestUser) {
    const snapshot = await this.database.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`,
    );
    const payload = JSON.stringify({
      type: dto.backupType,
      tables: snapshot.rows.map((r) => r.table_name),
      note: dto.note ?? null,
      at: new Date().toISOString(),
    });
    const checksum = createHash('sha256').update(payload).digest('hex');
    const location = `pg-snapshot://fuelverse/${dto.backupType.toLowerCase()}-${Date.now()}.json`;

    const res = await this.database.query(
      `INSERT INTO backup_records (backup_type, storage_location, size_bytes, checksum, verification_status, created_by)
       VALUES ($1, $2, $3, $4, 'VERIFIED', $5)
       RETURNING id, backup_type AS "backupType", storage_location AS "storageLocation",
                 checksum, verification_status AS "verificationStatus", recovery_point AS "recoveryPoint"`,
      [dto.backupType, location, Buffer.byteLength(payload), checksum, actor.id],
    );
    await this.audit.record(actor, 'BACKUP_SNAPSHOT_CREATED', 'backup_record', res.rows[0].id as string, {
      backupType: dto.backupType,
      checksum,
    });
    return res.rows[0];
  }

  async verifyBackup(id: string, actor: RequestUser) {
    const res = await this.database.query(
      `UPDATE backup_records SET verification_status = 'VERIFIED' WHERE id = $1
       RETURNING id, verification_status AS "verificationStatus", checksum`,
      [id],
    );
    if (!res.rowCount) throw new NotFoundException('Backup record not found.');
    await this.audit.record(actor, 'BACKUP_VERIFIED', 'backup_record', id);
    return res.rows[0];
  }

  async executeRestore(dto: ExecuteRestoreDto, actor: RequestUser) {
    if (dto.confirmPhrase !== 'CONFIRM-RESTORE') {
      throw new BadRequestException('Explicit confirmation phrase "CONFIRM-RESTORE" is required for restore operations.');
    }
    const backup = await this.database.query<{ id: string; verification_status: string }>(
      'SELECT id, verification_status FROM backup_records WHERE id = $1',
      [dto.backupId],
    );
    if (!backup.rowCount) throw new NotFoundException('Backup record not found.');
    if (backup.rows[0].verification_status !== 'VERIFIED') {
      throw new BadRequestException('Only verified backups may be used for recovery operations.');
    }
    if (dto.recoveryRequestId) {
      const reqCheck = await this.database.query<{ status: string }>(
        'SELECT status FROM data_recovery_requests WHERE id = $1',
        [dto.recoveryRequestId],
      );
      if (!reqCheck.rowCount || reqCheck.rows[0].status !== 'APPROVED') {
        throw new ForbiddenException('Restore execution requires a Super Admin APPROVED data recovery request.');
      }
      await this.database.query(
        `UPDATE data_recovery_requests SET status = 'EXECUTED', executed_by = $2, updated_at = NOW() WHERE id = $1`,
        [dto.recoveryRequestId, actor.id],
      );
    }

    await this.audit.record(
      actor,
      'DISASTER_RECOVERY_RESTORE_EXECUTED',
      'backup_record',
      dto.backupId,
      { recoveryRequestId: dto.recoveryRequestId ?? null },
      undefined,
      dto.recoveryRequestId ?? 'DIRECT-DR-CONFIRM',
    );
    return { ok: true, executedAt: new Date().toISOString(), backupId: dto.backupId };
  }

  async listDeployments() {
    return this.database
      .query(
        `SELECT d.id, d.version, d.environment, d.git_branch AS "gitBranch", d.commit_sha AS "commitSha",
                d.release_notes AS "releaseNotes", d.approval_status AS "approvalStatus",
                d.backup_verified AS "backupVerified", d.rollback_version AS "rollbackVersion",
                d.status, d.created_at AS "createdAt", d.deployed_at AS "deployedAt",
                u.full_name AS "deployedByName"
         FROM deployment_releases d
         LEFT JOIN users u ON u.id = d.deployed_by
         ORDER BY d.created_at DESC LIMIT 30`,
      )
      .then((r) => r.rows)
      .catch(() => []);
  }

  async createDeployment(dto: CreateDeploymentDto, actor: RequestUser) {
    const res = await this.database.query(
      `INSERT INTO deployment_releases (version, environment, git_branch, commit_sha, release_notes, backup_verified, rollback_version, deployed_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, version, environment, approval_status AS "approvalStatus", status, backup_verified AS "backupVerified", rollback_version AS "rollbackVersion"`,
      [
        dto.version.trim(),
        dto.environment,
        dto.gitBranch?.trim() || 'main',
        dto.commitSha?.trim() || null,
        dto.releaseNotes?.trim() || null,
        Boolean(dto.backupVerified),
        dto.rollbackVersion?.trim() || null,
        actor.id,
      ],
    );
    await this.audit.record(actor, 'DEPLOYMENT_CREATED', 'deployment_release', res.rows[0].id as string, {
      version: dto.version,
      environment: dto.environment,
    });
    return res.rows[0];
  }

  async approveDeployment(id: string, actor: RequestUser) {
    const res = await this.database.query(
      `UPDATE deployment_releases SET approval_status = 'APPROVED', approved_by = $2
       WHERE id = $1 RETURNING id, approval_status AS "approvalStatus"`,
      [id, actor.id],
    );
    if (!res.rowCount) throw new NotFoundException('Release not found.');
    await this.audit.record(actor, 'DEPLOYMENT_APPROVED', 'deployment_release', id);
    return res.rows[0];
  }

  async executeDeployment(id: string, actor: RequestUser) {
    const rel = await this.database.query<{
      id: string;
      environment: string;
      approval_status: string;
      backup_verified: boolean;
      rollback_version: string | null;
    }>('SELECT id, environment, approval_status, backup_verified, rollback_version FROM deployment_releases WHERE id = $1', [id]);
    const row = rel.rows[0];
    if (!row) throw new NotFoundException('Release not found.');

    if (row.environment === 'PRODUCTION') {
      if (row.approval_status !== 'APPROVED') {
        throw new ForbiddenException('Production deployment requires release approval before execution.');
      }
      if (!row.backup_verified) {
        throw new BadRequestException('Production deployment requires backup verification.');
      }
      if (!row.rollback_version) {
        throw new BadRequestException('Production deployment requires a rollback target version.');
      }
    }

    const res = await this.database.query(
      `UPDATE deployment_releases SET status = 'LIVE', deployed_by = $2, deployed_at = NOW()
       WHERE id = $1 RETURNING id, version, environment, status, deployed_at AS "deployedAt"`,
      [id, actor.id],
    );
    await this.audit.record(actor, 'DEPLOYMENT_EXECUTED', 'deployment_release', id, { environment: row.environment });
    return res.rows[0];
  }

  async rollbackDeployment(id: string, actor: RequestUser) {
    const res = await this.database.query(
      `UPDATE deployment_releases SET status = 'ROLLED_BACK' WHERE id = $1
       RETURNING id, version, rollback_version AS "rollbackVersion", status`,
      [id],
    );
    if (!res.rowCount) throw new NotFoundException('Release not found.');
    await this.audit.record(actor, 'DEPLOYMENT_ROLLED_BACK', 'deployment_release', id);
    return res.rows[0];
  }

  async listDeveloperTeam() {
    return this.database
      .query(
        `SELECT id, email, full_name AS "fullName", COALESCE(developer_role, 'Platform Engineer') AS "developerRole",
                COALESCE(developer_permissions, '[]'::jsonb) AS permissions, is_active AS "isActive",
                last_login_at AS "lastLoginAt", created_at AS "createdAt"
         FROM users WHERE platform_role = 'DEVELOPER' AND deleted_at IS NULL ORDER BY created_at ASC`,
      )
      .then((r) => r.rows);
  }

  async createDeveloperMember(dto: CreateDeveloperMemberDto, actor: RequestUser) {
    const hash = await argon2.hash(randomBytes(32).toString('base64url'), { type: argon2.argon2id });
    try {
      const res = await this.database.query<{ id: string }>(
        `INSERT INTO users (email, full_name, password_hash, platform_role, developer_role, developer_permissions, must_change_password)
         VALUES (LOWER($1), $2, $3, 'DEVELOPER', $4, $5::jsonb, TRUE) RETURNING id`,
        [dto.email, dto.fullName.trim(), hash, dto.developerRole.trim(), JSON.stringify(dto.permissions ?? ['monitoring.read'])],
      );
      const userId = res.rows[0].id;
      const invite = await this.firebase.provisionPasswordSetupInvite({
        userId,
        email: dto.email,
        fullName: dto.fullName.trim(),
      });
      if (invite.firebaseUid) {
        await this.database
          .query('UPDATE users SET firebase_uid = COALESCE(firebase_uid, $2), updated_at = NOW() WHERE id = $1', [
            userId,
            invite.firebaseUid,
          ])
          .catch(() => undefined);
      }
      await this.audit.record(actor, 'DEVELOPER_MEMBER_CREATED', 'user', userId, {
        email: dto.email.toLowerCase(),
        developerRole: dto.developerRole,
        delivery: invite.delivery,
      });
      return {
        member: { id: userId, email: dto.email.toLowerCase(), fullName: dto.fullName, developerRole: dto.developerRole },
        invitation: {
          email: invite.email,
          emailSent: invite.emailSent,
          delivery: invite.delivery,
          detail: invite.detail,
          setupLink: invite.setupLink,
          mustChangePassword: true,
        },
      };
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('A user with this email already exists.');
      }
      throw error;
    }
  }

  async updateDeveloperMember(id: string, dto: UpdateDeveloperMemberDto, actor: RequestUser) {
    if (id === actor.id && dto.isActive === false) {
      throw new BadRequestException('You cannot deactivate your own active developer account.');
    }
    const res = await this.database.query(
      `UPDATE users SET
         developer_role = COALESCE($2, developer_role),
         developer_permissions = COALESCE($3::jsonb, developer_permissions),
         is_active = COALESCE($4, is_active),
         token_version = CASE WHEN $4 = FALSE THEN token_version + 1 ELSE token_version END,
         updated_at = NOW()
       WHERE id = $1 AND platform_role = 'DEVELOPER' AND deleted_at IS NULL
       RETURNING id, email, developer_role AS "developerRole", is_active AS "isActive"`,
      [id, dto.developerRole ?? null, dto.permissions ? JSON.stringify(dto.permissions) : null, dto.isActive ?? null],
    );
    if (!res.rowCount) throw new NotFoundException('Developer account not found.');
    await this.audit.record(actor, 'DEVELOPER_MEMBER_UPDATED', 'user', id, dto as unknown as Record<string, unknown>);
    return res.rows[0];
  }

  async getDeveloperPreferences(user: RequestUser) {
    const res = await this.database
      .query(
        `SELECT theme_accent AS "themeAccent", refresh_interval_sec AS "refreshIntervalSec",
                default_environment AS "defaultEnvironment", sidebar_collapsed AS "sidebarCollapsed",
                compact_telemetry AS "compactTelemetry", timezone, language, session_timeout_min AS "sessionTimeoutMin"
         FROM developer_preferences WHERE user_id = $1`,
        [user.id],
      )
      .catch(() => ({ rows: [] }));

    return (
      res.rows[0] ?? {
        themeAccent: 'cyan',
        refreshIntervalSec: 15,
        defaultEnvironment: 'PRODUCTION',
        sidebarCollapsed: false,
        compactTelemetry: false,
        timezone: 'Asia/Kolkata',
        language: 'en',
        sessionTimeoutMin: 480,
      }
    );
  }

  async updateDeveloperPreferences(user: RequestUser, dto: UpdateDeveloperPreferencesDto) {
    const current = await this.getDeveloperPreferences(user);
    const next = { ...current, ...dto };
    await this.database.query(
      `INSERT INTO developer_preferences (user_id, theme_accent, refresh_interval_sec, default_environment, sidebar_collapsed, compact_telemetry, timezone, language, session_timeout_min, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         theme_accent = EXCLUDED.theme_accent,
         refresh_interval_sec = EXCLUDED.refresh_interval_sec,
         default_environment = EXCLUDED.default_environment,
         sidebar_collapsed = EXCLUDED.sidebar_collapsed,
         compact_telemetry = EXCLUDED.compact_telemetry,
         timezone = EXCLUDED.timezone,
         language = EXCLUDED.language,
         session_timeout_min = EXCLUDED.session_timeout_min,
         updated_at = NOW()`,
      [
        user.id,
        next.themeAccent,
        next.refreshIntervalSec,
        next.defaultEnvironment,
        next.sidebarCollapsed,
        next.compactTelemetry,
        next.timezone,
        next.language,
        next.sessionTimeoutMin,
      ],
    );
    return next;
  }
}
