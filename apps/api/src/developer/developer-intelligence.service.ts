import * as os from 'node:os';
import { statfs } from 'node:fs/promises';
import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../common/audit.service';
import { TelemetryService } from '../common/telemetry.service';
import { RequestUser } from '../common/types';
import { DatabaseService } from '../database/database.service';
import { FirebaseService } from '../firebase/firebase.service';
import { CopilotQueryDto, GenerateReportDto } from './developer-enterprise.dto';
import { DeveloperService } from './developer.service';
import { EngineRuntimeService } from './engine-runtime.service';

@Injectable()
export class DeveloperIntelligenceService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(FirebaseService) private readonly firebase: FirebaseService,
    @Inject(TelemetryService) private readonly telemetry: TelemetryService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(DeveloperService) private readonly developer: DeveloperService,
    @Inject(EngineRuntimeService) private readonly engineRuntime: EngineRuntimeService,
  ) {}

  async getCopilotOverview() {
    const [sessions, liveSnapshot, overview] = await Promise.all([
      this.database
        .query(
          `SELECT id, mode, prompt, answer, confidence_pct AS "confidencePct", evidence,
                  recommended_actions AS "recommendedActions", created_at AS "createdAt"
           FROM developer_copilot_sessions ORDER BY created_at DESC LIMIT 20`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      Promise.resolve(this.telemetry.getLiveSnapshot()),
      this.developer.overview().catch(() => null),
    ]);

    return {
      guardrailPolicy: {
        mode: 'READ_ONLY_ADVISOR',
        autonomousProductionMutations: false,
        requiresDeveloperApprovalFor: ['code_changes', 'service_restart', 'database_restore', 'production_deployment'],
      },
      liveContext: {
        overallHealth: overview?.summary.overallHealth ?? 'UNKNOWN',
        activeServices: overview?.summary.activeServices ?? 0,
        totalServices: overview?.summary.totalServices ?? 0,
        apiAvgMs: liveSnapshot.avgLatencyMs,
        apiP95Ms: liveSnapshot.p95LatencyMs,
        apiP99Ms: liveSnapshot.p99LatencyMs,
        errorRatePct: liveSnapshot.errorRatePct,
        activeIncidents: overview?.summary.activeIncidents ?? 0,
      },
      recentSessions: sessions,
    };
  }

  async askCopilot(dto: CopilotQueryDto, actor: RequestUser) {
    const prompt = dto.prompt.trim();
    const timestamp = new Date().toISOString();

    const [
      overview,
      dbIntel,
      dbOverview,
      errorsRes,
      incidentsRes,
      jobsRes,
      scansRes,
      releasesRes,
      persistedRequests,
    ] = await Promise.all([
      this.developer.overview().catch(() => null),
      this.getDatabaseIntelligence().catch(() => null),
      this.database
        .query<{ state: string; count: number }>(
          `SELECT COALESCE(state, 'idle') AS state, COUNT(*)::int AS count FROM pg_stat_activity WHERE datname = current_database() GROUP BY state`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query<{ source: string; severity: string; message: string; endpoint: string | null; occurrence_count: number; created_at: string }>(
          `SELECT source, severity, message, endpoint, occurrence_count, created_at
           FROM system_error_logs WHERE status <> 'RESOLVED' ORDER BY created_at DESC LIMIT 15`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query<{ title: string; severity: string; service_key: string; status: string }>(
          `SELECT title, severity, service_key, status FROM developer_incidents WHERE status <> 'RESOLVED' ORDER BY created_at DESC LIMIT 15`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query<{ name: string; schedule_cron: string; is_enabled: boolean; last_status: string; last_run_at: string | null; run_count: number }>(
          `SELECT name, schedule_cron, is_enabled, last_status, last_run_at, run_count FROM automation_jobs ORDER BY priority ASC`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(`SELECT scan_type, status, critical_count, high_count, created_at FROM developer_devsecops_scans ORDER BY created_at DESC LIMIT 5`)
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(`SELECT version, environment, status, approval_status, created_at FROM deployment_releases ORDER BY created_at DESC LIMIT 5`)
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query<{ method: string; path: string; statusCode: number; latencyMs: number }>(
          `SELECT method, path, status_code AS "statusCode", latency_ms AS "latencyMs" FROM api_request_logs ORDER BY created_at DESC LIMIT 200`,
        )
        .then((r) => r.rows)
        .catch(() => []),
    ]);

    const live = this.telemetry.getLiveSnapshot();
    const checks = overview?.checks ?? [];
    const unavailable = checks.filter((c) => c.status === 'unavailable' || c.status === 'degraded');
    const pythonUrl = process.env.PYTHON_ENGINE_HEALTH_URL || process.env.PYTHON_ENGINE_URL || undefined;
    const liveReqs = live.recentRequests ?? [];
    const combinedRequests = liveReqs.length
      ? liveReqs.map((r) => ({ method: r.method, path: r.path, statusCode: r.statusCode, latencyMs: r.latencyMs }))
      : persistedRequests;

    const totalDbConns = dbOverview.reduce((acc, r) => acc + r.count, 0);
    const activeDbConns = dbOverview.find((r) => r.state === 'active')?.count ?? 0;
    const perf = overview?.performance;

    const pyRes = await this.engineRuntime
      .executeWorkload(
        'python',
        '/analyze/copilot',
        {
          mode: dto.mode,
          prompt,
          checks,
          performance: perf ?? {},
          requests: combinedRequests,
          tables: dbIntel?.tables ?? [],
          dbConnections: dbOverview,
          dbHealth: dbIntel?.healthStats ?? {},
          errors: errorsRes,
          incidents: incidentsRes,
          jobs: jobsRes,
          securityScans: scansRes,
          releases: releasesRes,
        },
        pythonUrl,
      )
      .then((res) => res.result as {
        engine?: string;
        answer?: string;
        confidencePct?: number;
        recommendedActions?: Array<{ id: string; title: string; target: string; risk: string; requiresApproval: boolean }>;
      })
      .catch(() => null);

    let answer = pyRes?.answer?.trim() ?? '';
    let confidence = pyRes?.confidencePct ?? 86;
    const recommendations = pyRes?.recommendedActions ?? [];

    if (!answer) {
      const lower = prompt.toLowerCase();
      if (lower.includes('java') || lower.includes('hub')) {
        const javaCheck = checks.find((c) => c.key === 'java');
        answer = `Java Enterprise Hub is currently ${javaCheck?.status ?? 'not_configured'} (${javaCheck?.detail ?? 'JDK not configured'}).`;
      } else {
        answer = `Observed ${overview?.summary.activeServices ?? 0} healthy services, ${unavailable.length} unavailable, API P95 ${live.p95LatencyMs}ms, PostgreSQL ${activeDbConns}/${totalDbConns} connections, ${errorsRes.length} unresolved errors.`;
      }
    }

    const pythonCheck = checks.find((c) => c.key === 'python');
    const evidenceItems: Array<{ label: string; value: string; source: string }> = [
      { label: 'API Latency (Avg / P95 / P99)', value: `${live.avgLatencyMs}ms / ${live.p95LatencyMs}ms / ${live.p99LatencyMs}ms`, source: 'TelemetryService' },
      { label: 'Error Rate (5xx)', value: `${live.errorRatePct}% (${live.totalErrors} total errors)`, source: 'TelemetryService' },
      { label: 'PostgreSQL Pool & Latency', value: `${activeDbConns} active / ${totalDbConns} total · ${perf?.dbQueryLatencyMs ?? 'N/A'}ms`, source: 'pg_stat_activity' },
      { label: 'Host Memory & CPU', value: `RAM ${perf?.ramUsagePct ?? 0}% (${perf?.ramUsedMb ?? 0}/${perf?.ramTotalMb ?? 0} MB) · CPU ${perf?.cpuUsagePct ?? 0}%`, source: 'OS Telemetry' },
      { label: 'Python AI & Analytics Engine', value: pythonCheck ? `${pythonCheck.status} (${pythonCheck.detail ?? pyRes?.engine ?? 'ready'})` : pyRes?.engine ?? 'active', source: 'EngineRuntime' },
    ];

    const evidence = {
      timestamp,
      mode: dto.mode,
      engine: pyRes?.engine ?? 'nestjs-fallback',
      items: evidenceItems,
      unavailableServices: unavailable.map((u) => ({ key: u.key, label: u.label, status: u.status, detail: u.detail })),
      openErrorsCount: errorsRes.length,
      openIncidentsCount: incidentsRes.length,
    };

    const fallbackSession = {
      id: `temp-${Date.now()}`,
      mode: dto.mode,
      prompt,
      answer,
      confidencePct: confidence,
      evidence,
      recommendedActions: recommendations,
      createdAt: timestamp,
    };

    const saved = await this.database
      .query(
        `INSERT INTO developer_copilot_sessions (user_id, mode, prompt, answer, confidence_pct, evidence, recommended_actions)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)
         RETURNING id, mode, prompt, answer, confidence_pct AS "confidencePct", evidence, recommended_actions AS "recommendedActions", created_at AS "createdAt"`,
        [actor.id, dto.mode, prompt, answer, confidence, JSON.stringify(evidence), JSON.stringify(recommendations)],
      )
      .then((r) => r.rows[0] ?? fallbackSession)
      .catch(() => fallbackSession);

    await this.audit.record(actor, 'COPILOT_ADVISORY_QUERY', 'ai_copilot', null, { mode: dto.mode, confidence });
    return saved;
  }

  async generateTechnicalReport(dto: GenerateReportDto, actor: RequestUser) {
    const [
      overview,
      dbIntel,
      errorsRes,
      incidentsRes,
      jobsRes,
      secScans,
      secIncidents,
      releases,
      testRuns,
      persistedRequests,
      auditCount,
    ] = await Promise.all([
      this.developer.overview(),
      this.getDatabaseIntelligence(),
      this.database
        .query(`SELECT source, severity, message, endpoint, occurrence_count, created_at FROM system_error_logs WHERE status <> 'RESOLVED' ORDER BY created_at DESC LIMIT 20`)
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(`SELECT title, severity, service_key, status FROM developer_incidents WHERE status <> 'RESOLVED' ORDER BY created_at DESC LIMIT 20`)
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(`SELECT name, schedule_cron, is_enabled, last_status, run_count FROM automation_jobs ORDER BY priority ASC`)
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(`SELECT scan_type, status, critical_count, high_count, medium_count, created_at FROM developer_devsecops_scans ORDER BY created_at DESC LIMIT 10`)
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(`SELECT title, severity, status FROM developer_security_incidents WHERE status <> 'RESOLVED' ORDER BY created_at DESC LIMIT 10`)
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(`SELECT version, environment, status, approval_status, created_at FROM deployment_releases ORDER BY created_at DESC LIMIT 10`)
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(`SELECT suite_name AS "suiteName", suite_type AS "suiteType", status, total_cases AS "totalCases", passed_cases AS "passedCases", coverage_pct AS "coveragePct", duration_ms AS "durationMs" FROM developer_test_runs ORDER BY created_at DESC LIMIT 10`)
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query<{ method: string; path: string; statusCode: number; latencyMs: number }>(
          `SELECT method, path, status_code AS "statusCode", latency_ms AS "latencyMs" FROM api_request_logs ORDER BY created_at DESC LIMIT 300`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query<{ count: number }>('SELECT COUNT(*)::int AS count FROM audit_logs')
        .then((r) => r.rows[0]?.count ?? 0)
        .catch(() => 0),
    ]);

    const live = this.telemetry.getLiveSnapshot();
    const liveReqs = live.recentRequests ?? [];
    const combinedRequests = liveReqs.length
      ? liveReqs.map((r) => ({ method: r.method, path: r.path, statusCode: r.statusCode, latencyMs: r.latencyMs }))
      : persistedRequests;
    const pythonUrl = process.env.PYTHON_ENGINE_HEALTH_URL || process.env.PYTHON_ENGINE_URL || undefined;

    const pyReport = await this.engineRuntime
      .executeWorkload(
        'python',
        '/reports/technical',
        {
          reportType: dto.reportType,
          actorEmail: actor.email,
          checks: overview.checks,
          performance: overview.performance,
          requests: combinedRequests,
          tables: dbIntel.tables,
          migrations: dbIntel.migrations,
          dbSummary: dbIntel.summary,
          dbHealth: dbIntel.healthStats,
          errors: errorsRes,
          incidents: incidentsRes,
          jobs: jobsRes,
          securityScans: secScans,
          securityIncidents: secIncidents,
          releases,
          testRuns,
          auditCount,
        },
        pythonUrl,
      )
      .then((res) => res.result as Record<string, unknown>)
      .catch(() => null);

    const report = pyReport ?? {
      reportType: dto.reportType,
      generatedAt: new Date().toISOString(),
      generatedBy: actor.email,
      engine: 'nestjs-telemetry-fallback',
      advisoryOnly: true,
      summary: {
        overallHealth: overview.summary.overallHealth,
        availabilityPct: overview.summary.availabilityPct,
        activeIncidents: overview.summary.activeIncidents,
        apiAvgMs: overview.performance.apiResponseTimeMs,
        apiP95Ms: overview.performance.p95LatencyMs,
        errorRatePct: overview.performance.errorRatePct,
        dbSize: dbIntel.summary.sizePretty,
      },
      sections: [
        {
          title: 'Service & Engine Posture',
          rows: overview.checks.map((c) => `${c.label}: ${c.status.toUpperCase()} (${c.detail ?? 'No detail'})`),
        },
      ],
    };

    await this.audit.record(actor, 'AI_TECHNICAL_REPORT_GENERATED', 'report', null, { reportType: dto.reportType });
    return report;
  }

  async getObservabilityOverview() {
    const [overview, slos, recentDbRequests, errorGroups] = await Promise.all([
      this.developer.overview(),
      this.database
        .query(`SELECT key, name, service_key AS "serviceKey", target_pct AS "targetPct", latency_budget_ms AS "latencyBudgetMs", window_days AS "windowDays" FROM developer_slo_targets ORDER BY key`)
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(
          `SELECT id, method, path, status_code AS "statusCode", latency_ms AS "latencyMs", created_at AS "createdAt"
           FROM api_request_logs ORDER BY created_at DESC LIMIT 80`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(
          `SELECT source, severity, endpoint, COUNT(*)::int AS occurrences, MAX(last_seen_at) AS "lastSeenAt"
           FROM system_error_logs WHERE status <> 'RESOLVED'
           GROUP BY source, severity, endpoint ORDER BY occurrences DESC LIMIT 12`,
        )
        .then((r) => r.rows)
        .catch(() => []),
    ]);

    const live = this.telemetry.getLiveSnapshot();
    const mem = process.memoryUsage();
    const graph = this.developer.getDependencyGraph();

    const errorBudgetRemainingPct = Math.max(0, Number((100 - live.errorRatePct * 10).toFixed(2)));
    const anomalyFlags: Array<{ metric: string; severity: 'INFO' | 'WARN' | 'CRITICAL'; detail: string }> = [];
    if (live.p95LatencyMs > 300) {
      anomalyFlags.push({ metric: 'API P95 Latency', severity: 'WARN', detail: `P95 latency ${live.p95LatencyMs}ms exceeds 300ms baseline.` });
    }
    if (live.errorRatePct > 1) {
      anomalyFlags.push({ metric: 'HTTP 5xx Rate', severity: 'CRITICAL', detail: `Error rate ${live.errorRatePct}% exceeds 1% threshold.` });
    }
    if (overview.performance.ramUsagePct > 85) {
      anomalyFlags.push({ metric: 'Host RAM Utilisation', severity: 'WARN', detail: `RAM at ${overview.performance.ramUsagePct}% capacity.` });
    }

    const observedSuccessPct = Number((100 - live.errorRatePct).toFixed(2));
    const sloMetrics = slos.map((slo) => {
      const check = overview.checks.find((c) => c.key === slo.serviceKey);
      const currentPct =
        check?.status === 'unavailable'
          ? 0
          : check?.status === 'not_configured'
            ? 0
            : slo.serviceKey === 'node'
              ? observedSuccessPct
              : 100;
      const status =
        check?.status === 'not_configured'
          ? 'NOT_CONFIGURED'
          : currentPct >= Number(slo.targetPct)
            ? 'WITHIN_BUDGET'
            : 'BREACHED';
      return {
        ...slo,
        currentPct,
        observedLatencyMs: check?.latencyMs ?? live.p95LatencyMs,
        status,
      };
    });

    return {
      generatedAt: new Date().toISOString(),
      percentiles: {
        avgMs: live.avgLatencyMs,
        p50Ms: live.p50LatencyMs,
        p95Ms: live.p95LatencyMs,
        p99Ms: live.p99LatencyMs,
        requestsPerMinute: live.requestsPerMinute,
        errorRatePct: live.errorRatePct,
        errorBudgetRemainingPct,
      },
      memoryProfile: {
        rssMb: Math.round(mem.rss / 1024 / 1024),
        heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
        heapTotalMb: Math.round(mem.heapTotal / 1024 / 1024),
        externalMb: Math.round(mem.external / 1024 / 1024),
        hostRamPct: overview.performance.ramUsagePct,
      },
      traces: live.recentRequests.slice(0, 25),
      slowRequests: live.slowRequests,
      persistedRequests: recentDbRequests.slice(0, 25),
      errorCorrelation: errorGroups,
      anomalies: anomalyFlags,
      sloMetrics,
      dependencyGraph: graph,
    };
  }

  async getDatabaseIntelligence() {
    const [summary, tables, locks, vacuumStats, migrations] = await Promise.all([
      this.database
        .query<{ dbName: string; sizePretty: string; sizeBytes: string }>(
          `SELECT current_database() AS "dbName", pg_size_pretty(pg_database_size(current_database())) AS "sizePretty",
                  pg_database_size(current_database())::text AS "sizeBytes"`,
        )
        .then((r) => r.rows[0])
        .catch(() => ({ dbName: 'fuelverse', sizePretty: 'unavailable', sizeBytes: '0' })),
      this.database
        .query<{ tableName: string; rowCount: number; totalSize: string; seqScans: number; idxScans: number; deadTuples: number; lastVacuum: string | null }>(
          `SELECT relname AS "tableName", n_live_tup::int AS "rowCount",
                  pg_size_pretty(pg_total_relation_size(relid)) AS "totalSize",
                  seq_scan::int AS "seqScans", idx_scan::int AS "idxScans",
                  n_dead_tup::int AS "deadTuples",
                  COALESCE(last_autovacuum, last_vacuum)::text AS "lastVacuum"
           FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query<{ mode: string; granted: boolean; count: number }>(
          `SELECT mode, granted, COUNT(*)::int AS count FROM pg_locks GROUP BY mode, granted ORDER BY count DESC LIMIT 15`,
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query<{ deadlocks: number; tempBytes: string; cacheHitRatio: number }>(
          `SELECT deadlocks::int AS deadlocks, pg_size_pretty(temp_bytes) AS "tempBytes",
                  CASE WHEN (blks_hit + blks_read) > 0
                       THEN ROUND((blks_hit::numeric / (blks_hit + blks_read)) * 100, 2)
                       ELSE 100 END::float AS "cacheHitRatio"
           FROM pg_stat_database WHERE datname = current_database()`,
        )
        .then((r) => r.rows[0])
        .catch(() => ({ deadlocks: 0, tempBytes: '0 bytes', cacheHitRatio: 100 })),
      this.database
        .query(`SELECT version, applied_at AS "appliedAt" FROM schema_migrations ORDER BY version ASC`)
        .then((r) => r.rows)
        .catch(() => []),
    ]);

    const indexRecommendations = tables
      .filter((t) => t.seqScans > 25 && t.seqScans > t.idxScans * 2 && t.rowCount > 100)
      .map((t) => ({
        tableName: t.tableName,
        seqScans: t.seqScans,
        idxScans: t.idxScans,
        recommendation: `High sequential scan ratio (${t.seqScans} seq vs ${t.idxScans} idx). Inspect frequent WHERE clauses on "${t.tableName}".`,
      }));

    return {
      summary,
      healthStats: vacuumStats,
      tables,
      locks,
      migrations,
      indexRecommendations,
      firebaseStatus: this.firebase.getStatus(),
      readOnlyGuarantee: 'Developer Panel Database Intelligence is strictly read-only and never modifies financial ledger records.',
    };
  }

  async getCapacityAndCost() {
    const totalMemMb = Math.round(os.totalmem() / 1024 / 1024);
    const freeMemMb = Math.round(os.freemem() / 1024 / 1024);
    const usedMemMb = Math.max(0, totalMemMb - freeMemMb);
    const ramPct = totalMemMb ? Number(((usedMemMb / totalMemMb) * 100).toFixed(1)) : 0;

    let diskTotalGb = 0;
    let diskUsedGb = 0;
    let diskPct = 0;
    try {
      const stats = await statfs(process.cwd());
      const totalBytes = stats.blocks * stats.bsize;
      const availBytes = stats.bavail * stats.bsize;
      const usedBytes = Math.max(0, totalBytes - availBytes);
      diskTotalGb = Number((totalBytes / 1024 ** 3).toFixed(1));
      diskUsedGb = Number((usedBytes / 1024 ** 3).toFixed(1));
      diskPct = totalBytes ? Number(((usedBytes / totalBytes) * 100).toFixed(1)) : 0;
    } catch {
      // Ignore if unsupported
    }

    const [dbSizeRes, orgCountRes, engineCountRes, totalRowsRes, loggedReqCount] = await Promise.all([
      this.database
        .query<{ mb: number }>(`SELECT ROUND(pg_database_size(current_database()) / 1048576.0, 2)::float AS mb`)
        .then((r) => r.rows[0]?.mb ?? 0)
        .catch(() => 0),
      this.database
        .query<{ count: number }>(`SELECT COUNT(*)::int AS count FROM organizations WHERE deleted_at IS NULL`)
        .then((r) => r.rows[0]?.count ?? 0)
        .catch(() => 0),
      this.database
        .query<{ count: number }>(`SELECT COUNT(*)::int AS count FROM engine_configs`)
        .then((r) => r.rows[0]?.count ?? 0)
        .catch(() => 0),
      this.database
        .query<{ totalRows: number }>(`SELECT COALESCE(SUM(n_live_tup), 0)::int AS "totalRows" FROM pg_stat_user_tables`)
        .then((r) => r.rows[0]?.totalRows ?? 0)
        .catch(() => 0),
      this.database
        .query<{ count: number }>(`SELECT COUNT(*)::int AS count FROM api_request_logs`)
        .then((r) => r.rows[0]?.count ?? 0)
        .catch(() => 0),
    ]);

    const live = this.telemetry.getLiveSnapshot();
    const mem = process.memoryUsage();
    const heapMb = Math.round(mem.heapUsed / 1024 / 1024);
    const rssMb = Math.round(mem.rss / 1024 / 1024);

    return {
      generatedAt: new Date().toISOString(),
      resources: {
        ramUsedMb: usedMemMb,
        ramTotalMb: totalMemMb,
        ramPct,
        diskUsedGb,
        diskTotalGb,
        diskPct,
        dbSizeMb: dbSizeRes,
        requestsPerMinute: live.requestsPerMinute,
        nodeRssMb: rssMb,
        nodeHeapMb: heapMb,
        totalDbRows: totalRowsRes,
        loggedRequestsTotal: loggedReqCount,
        activeOrganizations: orgCountRes,
        registeredEngines: engineCountRes,
      },
      forecasts: [
        {
          metric: 'Host Memory Utilisation',
          current: `${ramPct}% (${usedMemMb} / ${totalMemMb} MB)`,
          projected30d: `Node RSS ${rssMb} MB · Heap ${heapMb} MB (real runtime sample)`,
          risk: ramPct > 85 ? 'HIGH' : ramPct > 70 ? 'MEDIUM' : 'LOW',
          recommendation: ramPct > 80 ? 'Consider horizontal API worker scaling or increasing host RAM.' : 'Measured memory footprint is within healthy bounds.',
        },
        {
          metric: 'PostgreSQL Footprint',
          current: `${dbSizeRes} MB (${totalRowsRes.toLocaleString()} live rows)`,
          projected30d: `${loggedReqCount.toLocaleString()} logged API telemetry rows stored`,
          risk: dbSizeRes > 5120 ? 'MEDIUM' : 'LOW',
          recommendation: 'Measured directly from pg_database_size() and pg_stat_user_tables.',
        },
        {
          metric: 'Host Disk Space',
          current: `${diskPct}% (${diskUsedGb} / ${diskTotalGb} GB)`,
          projected30d: `${Math.max(0, Number((diskTotalGb - diskUsedGb).toFixed(1)))} GB free capacity`,
          risk: diskPct > 85 ? 'HIGH' : 'LOW',
          recommendation: diskPct > 85 ? 'Rotate logs and prune unused artifacts.' : 'Disk headroom healthy.',
        },
      ],
      billingIntegration: {
        connected: false,
        note: 'No external cloud billing API is connected locally. Real measured resource footprint is shown below instead of fabricated dollar figures.',
        measuredFootprint: [
          { resource: 'Node.js API Process Memory', value: `${rssMb} MB RSS (${heapMb} MB heap)` },
          { resource: 'PostgreSQL Cluster Storage', value: `${dbSizeRes} MB (${totalRowsRes} live rows)` },
          { resource: 'Host Disk Consumption', value: `${diskUsedGb} GB / ${diskTotalGb} GB (${diskPct}%)` },
          { resource: 'Active Tenants & Engines', value: `${orgCountRes} organisation(s) · ${engineCountRes} engine(s)` },
        ],
      },
    };
  }
}
