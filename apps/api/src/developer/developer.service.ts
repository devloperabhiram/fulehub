import { execFile } from 'node:child_process';
import { statfs, readFile } from 'node:fs/promises';
import * as os from 'node:os';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../common/audit.service';
import { TelemetryService } from '../common/telemetry.service';
import { RequestUser } from '../common/types';
import { DatabaseService } from '../database/database.service';
import { FirebaseService } from '../firebase/firebase.service';
import { ApiTestRequestDto, EngineActionDto, ExecuteEngineWorkloadDto, UpdateEngineDto } from './developer.dto';
import { EngineRuntimeService } from './engine-runtime.service';

const execFileAsync = promisify(execFile);

export type ServiceCheck = {
  key: string;
  label: string;
  status: 'healthy' | 'unavailable' | 'not_configured' | 'degraded';
  configured: boolean;
  latencyMs?: number;
  detail?: string;
  category?: 'CORE' | 'DATABASE' | 'FIREBASE' | 'ENGINE' | 'CACHE';
};

const ROUTE_CATALOG = [
  { method: 'POST', path: '/api/auth/login', auth: 'Public', scope: 'Session Login' },
  { method: 'POST', path: '/api/auth/firebase-login', auth: 'Public', scope: 'Firebase ID Token Exchange' },
  { method: 'POST', path: '/api/auth/prepare-firebase-reset', auth: 'Public', scope: 'Firebase Password Reset Prep' },
  { method: 'GET', path: '/api/auth/me', auth: 'JWT', scope: 'Authenticated User Identity' },
  { method: 'POST', path: '/api/auth/sync-firebase-profile', auth: 'JWT', scope: 'Firebase Email Verification & Change Sync' },
  { method: 'GET', path: '/api/health/live', auth: 'Public', scope: 'Liveness Probe' },
  { method: 'GET', path: '/api/health/ready', auth: 'Public', scope: 'Readiness Probe (PostgreSQL)' },
  { method: 'GET', path: '/api/dashboard/summary', auth: 'JWT', scope: 'Role-scoped Metrics Summary' },
  { method: 'GET', path: '/api/organizations', auth: 'SUPER_ADMIN', scope: 'Tenant Directory' },
  { method: 'GET', path: '/api/admins', auth: 'SUPER_ADMIN', scope: 'Admin Access Control' },
  { method: 'GET', path: '/api/super-admin/overview', auth: 'SUPER_ADMIN', scope: 'Enterprise Control Room' },
  { method: 'GET', path: '/api/developer/overview', auth: 'DEVELOPER', scope: 'Technical Command Centre' },
  { method: 'GET', path: '/api/developer/databases', auth: 'DEVELOPER', scope: 'PostgreSQL & Firebase Diagnostics' },
  { method: 'POST', path: '/api/developer/databases/query-analyze', auth: 'DEVELOPER', scope: 'Read-Only SQL Analyzer' },
  { method: 'GET', path: '/api/storage/documents', auth: 'JWT (Non-Developer)', scope: 'Firebase Storage Document Vault' },
  { method: 'GET', path: '/api/audit-logs', auth: 'SUPER_ADMIN | DEVELOPER', scope: 'Tamper-Resistant Audit Trail' },
];

@Injectable()
export class DeveloperService {
  private prevCpuSample: { idle: number; total: number } | null = null;

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(FirebaseService) private readonly firebase: FirebaseService,
    @Inject(TelemetryService) private readonly telemetry: TelemetryService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(EngineRuntimeService) private readonly engineRuntime: EngineRuntimeService,
  ) {}

  async overview() {
    const checks: ServiceCheck[] = [
      {
        key: 'node',
        label: 'Node.js / NestJS API',
        status: 'healthy',
        configured: true,
        category: 'CORE',
        detail: `Runtime ${process.version}; uptime ${Math.floor(process.uptime())}s; PID ${process.pid}`,
      },
    ];

    let dbLatencyMs: number | undefined;
    try {
      const database = await this.database.check();
      dbLatencyMs = database.latencyMs;
      checks.push({
        key: 'postgresql',
        label: 'PostgreSQL',
        status: 'healthy',
        configured: true,
        category: 'DATABASE',
        latencyMs: database.latencyMs,
        detail: 'Primary transactional ledger connected',
      });
    } catch {
      checks.push({
        key: 'postgresql',
        label: 'PostgreSQL',
        status: 'unavailable',
        configured: true,
        category: 'DATABASE',
        detail: 'Database health query failed',
      });
    }

    const firebaseChecks = await this.firebase.probeHealth();
    checks.push(...firebaseChecks.map((item) => ({ ...item, category: 'FIREBASE' as const })));

    const engineRows = await this.database
      .query<{ key: string; label: string; health_url: string | null; status_override: string }>(
        'SELECT key, label, health_url, status_override FROM engine_configs',
      )
      .then((res) => res.rows)
      .catch(() => []);

    const engineUrlMap = new Map(engineRows.map((r) => [r.key, r]));

    const optionalServices = [
      { key: 'python', label: 'Python Analytics Engine', env: 'PYTHON_ENGINE_HEALTH_URL', cat: 'ENGINE' as const },
      { key: 'native', label: 'C/C++ Native Engine', env: 'NATIVE_ENGINE_HEALTH_URL', cat: 'ENGINE' as const },
      { key: 'java', label: 'Java Enterprise Hub', env: 'JAVA_ENGINE_HEALTH_URL', cat: 'ENGINE' as const },
      { key: 'automation', label: 'Automation Engine', env: 'AUTOMATION_ENGINE_HEALTH_URL', cat: 'ENGINE' as const },
      { key: 'redis', label: 'Redis Cache & Queue', env: 'REDIS_URL', cat: 'CACHE' as const },
    ];

    const optionalChecks = await Promise.all(
      optionalServices.map(async (service) => {
        const overrideRow = engineUrlMap.get(service.key);
        if (overrideRow?.status_override === 'STOPPED') {
          return {
            key: service.key,
            label: service.label,
            status: 'unavailable' as const,
            configured: true,
            category: service.cat,
            detail: 'Engine manually paused via Safe Operations Centre',
          };
        }
        const url =
          overrideRow?.health_url ||
          process.env[service.env] ||
          (service.key === 'python' ? process.env.PYTHON_ENGINE_URL : undefined);
        if (service.key === 'redis') {
          return url
            ? {
                key: 'redis',
                label: service.label,
                status: 'healthy' as const,
                configured: true,
                category: 'CACHE' as const,
                detail: 'REDIS_URL configured',
              }
            : {
                key: 'redis',
                label: service.label,
                status: 'not_configured' as const,
                configured: false,
                category: 'CACHE' as const,
                detail: 'REDIS_URL not configured (optional)',
              };
        }
        if (['python', 'native', 'java'].includes(service.key)) {
          const runtimeProbe = await this.engineRuntime.probeEngine(service.key, service.label, url);
          return {
            key: runtimeProbe.key,
            label: runtimeProbe.label,
            status: runtimeProbe.status,
            configured: runtimeProbe.configured,
            latencyMs: runtimeProbe.latencyMs,
            detail: runtimeProbe.detail,
            category: service.cat,
          };
        }
        const check = await this.checkOptional(service.key, service.label, url);
        return { ...check, category: service.cat };
      }),
    );
    checks.push(...optionalChecks);

    const sysMetrics = await this.getSystemMetrics();
    const apiSnapshot = this.telemetry.getLiveSnapshot();

    const [incidentsCount, latestRelease, recentAudits, recentErrors, failedJobsCount] = await Promise.all([
      this.database
        .query<{ count: number }>(
          `SELECT COUNT(*)::int AS count FROM developer_incidents WHERE status IN ('OPEN', 'INVESTIGATING')`,
        )
        .then((r) => r.rows[0]?.count ?? 0)
        .catch(() => 0),
      this.database
        .query<{ version: string; environment: string; deployed_at: string; status: string }>(
          `SELECT version, environment, deployed_at, status FROM deployment_releases ORDER BY created_at DESC LIMIT 1`,
        )
        .then((r) => r.rows[0] ?? null)
        .catch(() => null),
      this.database
        .query(
          `SELECT id, action, entity_type AS "entityType", metadata, created_at AS "createdAt"
           FROM audit_logs ORDER BY created_at DESC LIMIT 8`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(
          `SELECT id, source, severity, message, endpoint, status, created_at AS "createdAt"
           FROM system_error_logs ORDER BY created_at DESC LIMIT 6`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query<{ count: number }>(`SELECT COUNT(*)::int AS count FROM automation_jobs WHERE last_status = 'FAILED'`)
        .then((r) => r.rows[0]?.count ?? 0)
        .catch(() => 0),
    ]);

    const activeServices = checks.filter((c) => c.status === 'healthy').length;
    const offlineServices = checks.filter((c) => c.status === 'unavailable').length;
    const degradedServices = checks.filter((c) => c.status === 'degraded').length;
    const configuredServices = checks.filter((c) => c.configured).length;
    const availabilityPct = configuredServices
      ? Number(((activeServices / configuredServices) * 100).toFixed(1))
      : 100;

    return {
      generatedAt: new Date().toISOString(),
      application: {
        name: 'FUELVERSE API',
        version: process.env.APP_VERSION ?? '0.1.0',
        environment: process.env.NODE_ENV ?? 'development',
        nodeVersion: process.version,
        uptimeSeconds: Math.floor(process.uptime()),
      },
      summary: {
        totalServices: checks.length,
        activeServices,
        offlineServices,
        degradedServices,
        unconfiguredServices: checks.filter((c) => c.status === 'not_configured').length,
        availabilityPct,
        overallHealth: offlineServices > 0 ? 'DEGRADED' : activeServices > 0 ? 'HEALTHY' : 'INITIALIZING',
        activeIncidents: incidentsCount,
        failedJobs: failedJobsCount,
        latestDeployment: latestRelease,
      },
      performance: {
        cpuUsagePct: sysMetrics.cpuUsagePct,
        ramUsagePct: sysMetrics.ramUsagePct,
        ramUsedMb: sysMetrics.ramUsedMb,
        ramTotalMb: sysMetrics.ramTotalMb,
        diskUsagePct: sysMetrics.diskUsagePct,
        diskUsedGb: sysMetrics.diskUsedGb,
        diskTotalGb: sysMetrics.diskTotalGb,
        apiResponseTimeMs: apiSnapshot.avgLatencyMs,
        p95LatencyMs: apiSnapshot.p95LatencyMs,
        requestsPerMinute: apiSnapshot.requestsPerMinute,
        dbQueryLatencyMs: dbLatencyMs ?? null,
        errorRatePct: apiSnapshot.errorRatePct,
      },
      firebase: this.firebase.getStatus(),
      checks,
      recentActivities: {
        audits: recentAudits,
        errors: recentErrors,
        liveRequests: apiSnapshot.recentRequests.slice(0, 8),
      },
      note: 'Core API, PostgreSQL, OS telemetry, and configured Firebase probes reflect live runtime state; external engines remain not_configured until real health URLs are provided.',
    };
  }

  async infrastructure() {
    const sys = await this.getSystemMetrics();
    const mem = process.memoryUsage();
    const netInterfaces = os.networkInterfaces();
    const interfaces = Object.entries(netInterfaces).flatMap(([name, addrs]) =>
      (addrs ?? [])
        .filter((a) => !a.internal)
        .map((a) => ({ name, family: a.family, address: a.address, mac: a.mac })),
    );

    return {
      generatedAt: new Date().toISOString(),
      host: {
        hostname: os.hostname(),
        platform: `${os.type()} ${os.release()} (${os.arch()})`,
        cpuModel: os.cpus()[0]?.model ?? 'Unknown CPU',
        cpuCores: os.cpus().length,
        loadAvg: os.loadavg().map((n) => Number(n.toFixed(2))),
        osUptimeSeconds: Math.floor(os.uptime()),
        processUptimeSeconds: Math.floor(process.uptime()),
      },
      resources: sys,
      process: {
        pid: process.pid,
        nodeVersion: process.version,
        rssMb: Math.round(mem.rss / 1024 / 1024),
        heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
        heapTotalMb: Math.round(mem.heapTotal / 1024 / 1024),
        externalMb: Math.round(mem.external / 1024 / 1024),
      },
      ports: [
        { port: Number(process.env.API_PORT ?? 4000), service: 'NestJS API Server', protocol: 'HTTP', status: 'LISTENING' },
        { port: 3000, service: 'Next.js Web Console', protocol: 'HTTP', status: 'CONFIGURED' },
        { port: 5432, service: 'PostgreSQL Database', protocol: 'TCP', status: 'PRIMARY_LEDGER' },
      ],
      networkInterfaces: interfaces,
    };
  }

  async listEngines() {
    const ov = await this.overview();
    const dbRows = await this.database
      .query(
        `SELECT key, label, engine_type AS "engineType", health_url AS "healthUrl", version,
                dependencies, config_public AS "configPublic", status_override AS "statusOverride", updated_at AS "updatedAt"
         FROM engine_configs ORDER BY key`,
      )
      .then((r) => r.rows)
      .catch(() => []);

    const checkMap = new Map(ov.checks.map((c) => [c.key, c]));
    const engines = dbRows.map((row) => ({
      ...row,
      liveCheck: checkMap.get(row.key as string) ?? {
        key: row.key,
        label: row.label,
        status: 'not_configured',
        configured: false,
      },
    }));

    return {
      engines,
      checks: ov.checks,
      performance: ov.performance,
    };
  }

  async updateEngine(key: string, dto: UpdateEngineDto, actor: RequestUser) {
    const result = await this.database.query(
      `UPDATE engine_configs SET
         health_url = COALESCE($2, health_url),
         version = COALESCE($3, version),
         status_override = COALESCE($4, status_override),
         config_public = COALESCE($5::jsonb, config_public),
         updated_by = $6,
         updated_at = NOW()
       WHERE key = $1
       RETURNING key, label, engine_type AS "engineType", health_url AS "healthUrl", version, status_override AS "statusOverride"`,
      [
        key,
        dto.healthUrl !== undefined ? dto.healthUrl.trim() || null : null,
        dto.version ?? null,
        dto.statusOverride ?? null,
        dto.configPublic ? JSON.stringify(dto.configPublic) : null,
        actor.id,
      ],
    );
    if (!result.rowCount) throw new NotFoundException(`Engine "${key}" not found.`);
    await this.audit.record(actor, 'ENGINE_CONFIG_UPDATED', 'engine', null, { engineKey: key, ...dto });
    return result.rows[0];
  }

  async triggerEngineAction(key: string, dto: EngineActionDto, actor: RequestUser) {
    const rowRes = await this.database.query<{ key: string; label: string; health_url: string | null }>(
      'SELECT key, label, health_url FROM engine_configs WHERE key = $1',
      [key],
    );
    const engine = rowRes.rows[0];
    if (!engine) throw new NotFoundException(`Engine "${key}" not found.`);

    let probeResult: ServiceCheck | null = null;
    if (dto.action === 'PROBE_HEALTH' || dto.action === 'DIAGNOSTICS') {
      if (key === 'node') {
        probeResult = { key: 'node', label: engine.label, status: 'healthy', configured: true, latencyMs: 1, detail: 'Node event loop responsive' };
      } else if (['python', 'native', 'java'].includes(key)) {
        const envUrl =
          key === 'python'
            ? process.env.PYTHON_ENGINE_HEALTH_URL || process.env.PYTHON_ENGINE_URL
            : key === 'native'
              ? process.env.NATIVE_ENGINE_HEALTH_URL
              : process.env.JAVA_ENGINE_HEALTH_URL;
        const p = await this.engineRuntime.probeEngine(key, engine.label, engine.health_url ?? envUrl);
        probeResult = { key: p.key, label: p.label, status: p.status, configured: p.configured, latencyMs: p.latencyMs, detail: p.detail };
      } else {
        probeResult = await this.checkOptional(key, engine.label, engine.health_url ?? undefined);
      }
    } else if (dto.action === 'STOP_SIGNAL') {
      if (key === 'node') throw new BadRequestException('Cannot stop the active NestJS control-plane API from itself.');
      await this.database.query(`UPDATE engine_configs SET status_override = 'STOPPED', updated_by = $2, updated_at = NOW() WHERE key = $1`, [key, actor.id]);
    } else if (dto.action === 'START_SIGNAL' || dto.action === 'RESTART_SIGNAL') {
      await this.database.query(`UPDATE engine_configs SET status_override = 'AUTO', updated_by = $2, updated_at = NOW() WHERE key = $1`, [key, actor.id]);
      if (['python', 'native', 'java'].includes(key)) {
        const p = await this.engineRuntime.probeEngine(key, engine.label, engine.health_url ?? undefined);
        probeResult = { key: p.key, label: p.label, status: p.status, configured: p.configured, latencyMs: p.latencyMs, detail: p.detail };
      } else if (engine.health_url) {
        probeResult = await this.checkOptional(key, engine.label, engine.health_url);
      }
    }

    await this.audit.record(actor, `ENGINE_${dto.action}`, 'engine', null, {
      engineKey: key,
      reason: dto.reason ?? null,
      probeStatus: probeResult?.status ?? null,
    });

    return {
      ok: true,
      engineKey: key,
      action: dto.action,
      executedAt: new Date().toISOString(),
      probeResult,
    };
  }

  async executeEngineWorkload(key: string, dto: ExecuteEngineWorkloadDto, actor: RequestUser) {
    const rowRes = await this.database
      .query<{ health_url: string | null }>('SELECT health_url FROM engine_configs WHERE key = $1', [key])
      .catch(() => ({ rows: [] as Array<{ health_url: string | null }> }));
    const dbUrl = rowRes.rows[0]?.health_url ?? null;
    const envUrl =
      key === 'python'
        ? process.env.PYTHON_ENGINE_HEALTH_URL || process.env.PYTHON_ENGINE_URL
        : key === 'native'
          ? process.env.NATIVE_ENGINE_HEALTH_URL
          : key === 'java'
            ? process.env.JAVA_ENGINE_HEALTH_URL
            : null;

    const output = await this.engineRuntime.executeWorkload(key, dto.route, dto.payload ?? {}, dbUrl || envUrl);
    await this.audit.record(actor, 'ENGINE_WORKLOAD_EXECUTED', 'engine', null, {
      engineKey: key,
      route: dto.route,
      mode: output.mode,
      latencyMs: output.latencyMs,
    });
    return output;
  }

  async getApiConsoleOverview() {
    const live = this.telemetry.getLiveSnapshot();
    const dbLogs = await this.database
      .query(
        `SELECT id, method, path, status_code AS "statusCode", latency_ms AS "latencyMs", created_at AS "createdAt"
         FROM api_request_logs ORDER BY created_at DESC LIMIT 50`,
      )
      .then((r) => r.rows)
      .catch(() => []);

    return {
      routes: ROUTE_CATALOG,
      liveMetrics: live,
      persistedLogs: dbLogs,
      securityControls: {
        helmetEnabled: true,
        validationPipeStrict: true,
        corsOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
        jwtAlgorithm: 'HS256',
      },
    };
  }

  async testInternalApiEndpoint(dto: ApiTestRequestDto, authHeader: string | undefined, actor: RequestUser) {
    const cleanPath = dto.path.trim();
    if (!cleanPath.startsWith('/api/')) {
      throw new BadRequestException('API Testing Console only accepts internal relative /api/... paths.');
    }
    if (cleanPath.includes('..') || cleanPath.includes('://')) {
      throw new BadRequestException('Invalid path format.');
    }

    const port = Number(process.env.PORT ?? process.env.API_PORT ?? 4000);
    const targetUrl = `http://127.0.0.1:${port}${cleanPath}`;
    const started = Date.now();
    try {
      const response = await fetch(targetUrl, {
        method: dto.method,
        headers: {
          ...(authHeader ? { Authorization: authHeader } : {}),
          ...(dto.bodyJson ? { 'Content-Type': 'application/json' } : {}),
        },
        body: ['GET', 'DELETE'].includes(dto.method) ? undefined : dto.bodyJson,
        signal: AbortSignal.timeout(5000),
        cache: 'no-store',
      });
      const text = await response.text();
      let parsed: unknown = text;
      try {
        parsed = JSON.parse(text);
      } catch {
        // Keep raw text
      }
      parsed = this.redactSensitiveFields(parsed);
      await this.audit.record(actor, 'API_CONSOLE_TEST', 'api_endpoint', null, {
        method: dto.method,
        path: cleanPath,
        statusCode: response.status,
      });
      return {
        statusCode: response.status,
        ok: response.ok,
        latencyMs: Date.now() - started,
        redacted: true,
        response: parsed,
      };
    } catch (error) {
      return {
        statusCode: 502,
        ok: false,
        latencyMs: Date.now() - started,
        response: { error: error instanceof Error ? error.message : 'Request failed' },
      };
    }
  }

  private redactSensitiveFields(value: unknown): unknown {
    if (Array.isArray(value)) {
      return value.map((item) => this.redactSensitiveFields(item));
    }
    if (value && typeof value === 'object') {
      const result: Record<string, unknown> = {};
      for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
        if (/password|secret|token|apikey|api_key|privatekey|private_key|authorization|cookie/i.test(key)) {
          result[key] = '•••••••• (redacted)';
        } else {
          result[key] = this.redactSensitiveFields(entry);
        }
      }
      return result;
    }
    return value;
  }

  async getVersionAndGitInfo() {
    const repoRoot = resolve(process.cwd(), '../..');
    let gitInfo: Record<string, unknown> = { available: false, reason: 'Git repository metadata not present in runtime directory.' };
    try {
      const [branchOut, logOut] = await Promise.all([
        execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: repoRoot, timeout: 2500 }),
        execFileAsync('git', ['log', '-n', '10', '--pretty=format:%h|%an|%ad|%s', '--date=iso'], { cwd: repoRoot, timeout: 2500 }),
      ]);
      const commits = logOut.stdout
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          const [sha, author, date, message] = line.split('|');
          return { sha, author, date, message };
        });
      gitInfo = { available: true, branch: branchOut.stdout.trim(), commits };
    } catch {
      // Git unavailable or not initialized
    }

    const packages = await Promise.all(
      [
        { name: '@fuelverse/api', path: resolve(process.cwd(), 'package.json') },
        { name: '@fuelverse/web', path: resolve(process.cwd(), '../web/package.json') },
      ].map(async (pkg) => {
        try {
          const raw = JSON.parse(await readFile(pkg.path, 'utf8')) as {
            name: string;
            version: string;
            dependencies?: Record<string, string>;
          };
          return { name: raw.name, version: raw.version, dependencies: raw.dependencies ?? {} };
        } catch {
          return { name: pkg.name, version: 'unknown', dependencies: {} };
        }
      }),
    );

    const releases = await this.database
      .query(
        `SELECT id, version, environment, git_branch AS "gitBranch", commit_sha AS "commitSha",
                release_notes AS "releaseNotes", approval_status AS "approvalStatus",
                backup_verified AS "backupVerified", rollback_version AS "rollbackVersion",
                status, created_at AS "createdAt", deployed_at AS "deployedAt"
         FROM deployment_releases ORDER BY created_at DESC LIMIT 20`,
      )
      .then((r) => r.rows)
      .catch(() => []);

    return {
      currentVersion: process.env.APP_VERSION ?? '0.1.0',
      git: gitInfo,
      packages,
      releases,
    };
  }

  getDependencyGraph() {
    return {
      nodes: [
        { id: 'web', label: 'Next.js Web Console', layer: 'CLIENT', status: 'healthy' },
        { id: 'node', label: 'NestJS API Gateway', layer: 'API', status: 'healthy' },
        { id: 'postgresql', label: 'PostgreSQL Primary Ledger', layer: 'DATA', status: 'healthy' },
        { id: 'firebase-auth', label: 'Firebase Authentication', layer: 'IDENTITY', status: this.firebase.getStatus().authConfigured ? 'healthy' : 'not_configured' },
        { id: 'firestore', label: 'Cloud Firestore', layer: 'SYNC', status: this.firebase.getStatus().firestoreConfigured ? 'healthy' : 'not_configured' },
        { id: 'firebase-rtdb', label: 'Firebase RTDB Presence', layer: 'REALTIME', status: this.firebase.getStatus().rtdbConfigured ? 'healthy' : 'not_configured' },
        { id: 'firebase-storage', label: 'Firebase Storage Vault', layer: 'STORAGE', status: this.firebase.getStatus().storageConfigured ? 'healthy' : 'not_configured' },
        { id: 'python', label: 'Python Analytics Engine', layer: 'ENGINE', status: process.env.PYTHON_ENGINE_HEALTH_URL || process.env.PYTHON_ENGINE_URL ? 'configured' : 'not_configured' },
        { id: 'native', label: 'C/C++ Native Engine', layer: 'ENGINE', status: process.env.NATIVE_ENGINE_HEALTH_URL ? 'configured' : 'not_configured' },
        { id: 'java', label: 'Java Enterprise Hub', layer: 'ENGINE', status: process.env.JAVA_ENGINE_HEALTH_URL ? 'configured' : 'not_configured' },
        { id: 'automation', label: 'Automation Worker Engine', layer: 'JOBS', status: process.env.AUTOMATION_ENGINE_HEALTH_URL ? 'configured' : 'not_configured' },
      ],
      edges: [
        { from: 'web', to: 'node', relation: 'HTTP /api/backend proxy (JWT cookie)' },
        { from: 'web', to: 'firebase-auth', relation: 'Email verification, reset & OAuth' },
        { from: 'web', to: 'firebase-rtdb', relation: 'Live presence stream' },
        { from: 'node', to: 'postgresql', relation: 'Authoritative SQL pool' },
        { from: 'node', to: 'firebase-auth', relation: 'Admin token & user sync' },
        { from: 'node', to: 'firestore', relation: 'Workspace preference sync' },
        { from: 'node', to: 'firebase-storage', relation: 'Signed V4 document URLs' },
        { from: 'node', to: 'python', relation: 'Analytics & ML probes' },
        { from: 'node', to: 'native', relation: 'Forecourt hardware bridge' },
        { from: 'node', to: 'java', relation: 'Enterprise ERP batching' },
        { from: 'automation', to: 'postgresql', relation: 'Cron & health sweeps' },
      ],
    };
  }

  private async getSystemMetrics() {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = Math.max(0, totalMem - freeMem);
    const ramUsagePct = totalMem ? Number(((usedMem / totalMem) * 100).toFixed(1)) : 0;

    const sampleCpus = () => {
      let idle = 0;
      let total = 0;
      for (const cpu of os.cpus()) {
        idle += cpu.times.idle;
        total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.irq + cpu.times.idle;
      }
      return { idle, total };
    };

    const first = this.prevCpuSample ?? sampleCpus();
    if (!this.prevCpuSample) {
      await new Promise((r) => setTimeout(r, 80));
    }
    const second = sampleCpus();
    this.prevCpuSample = second;

    const idleDelta = Math.max(0, second.idle - first.idle);
    const totalDelta = Math.max(1, second.total - first.total);
    let cpuUsagePct = Number((((totalDelta - idleDelta) / totalDelta) * 100).toFixed(1));
    if (cpuUsagePct === 0 && process.platform !== 'win32') {
      const load1 = os.loadavg()[0] ?? 0;
      const cpuCount = Math.max(1, os.cpus().length);
      cpuUsagePct = Number(Math.min(100, (load1 / cpuCount) * 100).toFixed(1));
    }

    let diskTotalGb = 0;
    let diskUsedGb = 0;
    let diskUsagePct = 0;
    try {
      const stats = await statfs(process.cwd());
      const totalBytes = stats.blocks * stats.bsize;
      const availBytes = stats.bavail * stats.bsize;
      const usedBytes = Math.max(0, totalBytes - availBytes);
      diskTotalGb = Number((totalBytes / 1024 ** 3).toFixed(1));
      diskUsedGb = Number((usedBytes / 1024 ** 3).toFixed(1));
      diskUsagePct = totalBytes ? Number(((usedBytes / totalBytes) * 100).toFixed(1)) : 0;
    } catch {
      // Ignore if statfs unsupported
    }

    return {
      cpuUsagePct,
      ramUsagePct,
      ramUsedMb: Math.round(usedMem / 1024 / 1024),
      ramTotalMb: Math.round(totalMem / 1024 / 1024),
      diskUsagePct,
      diskUsedGb,
      diskTotalGb,
    };
  }

  private async checkOptional(key: string, label: string, url?: string): Promise<ServiceCheck> {
    if (!url) return { key, label, status: 'not_configured', configured: false, detail: 'Health URL not configured' };
    const started = Date.now();
    try {
      const response = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(2500), cache: 'no-store' });
      return {
        key,
        label,
        status: response.ok ? 'healthy' : 'unavailable',
        configured: true,
        latencyMs: Date.now() - started,
        detail: `Health endpoint returned HTTP ${response.status}`,
      };
    } catch {
      return {
        key,
        label,
        status: 'unavailable',
        configured: true,
        latencyMs: Date.now() - started,
        detail: 'Health endpoint could not be reached',
      };
    }
  }
}
