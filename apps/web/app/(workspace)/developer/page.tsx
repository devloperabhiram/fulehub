'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Code2,
  Cpu,
  Database,
  Flame,
  FolderArchive,
  Gauge,
  Layers3,
  Plug,
  Radio,
  RefreshCw,
  Rocket,
  Server,
  ShieldCheck,
  Terminal,
  Workflow,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';
import { MeterBar, SparklineSvg } from '@/components/enterprise-ui';

type Service = {
  key: string;
  label: string;
  status: 'healthy' | 'unavailable' | 'not_configured' | 'degraded';
  configured: boolean;
  latencyMs?: number;
  detail?: string;
  category?: string;
};

type Overview = {
  generatedAt: string;
  application: { name: string; version: string; environment: string; nodeVersion?: string; uptimeSeconds?: number };
  summary: {
    totalServices: number;
    activeServices: number;
    offlineServices: number;
    degradedServices: number;
    unconfiguredServices: number;
    availabilityPct: number;
    overallHealth: string;
    activeIncidents: number;
    failedJobs: number;
    latestDeployment: { version: string; environment: string; status: string; deployed_at: string | null } | null;
  };
  performance: {
    cpuUsagePct: number;
    ramUsagePct: number;
    ramUsedMb: number;
    ramTotalMb: number;
    diskUsagePct: number;
    diskUsedGb: number;
    diskTotalGb: number;
    apiResponseTimeMs: number;
    p95LatencyMs: number;
    requestsPerMinute: number;
    dbQueryLatencyMs: number | null;
    errorRatePct: number;
  };
  firebase?: { configured: boolean; projectId: string | null; firestoreDatabaseId?: string };
  checks: Service[];
  recentActivities: {
    audits: Array<{ id: string; action: string; entityType: string; createdAt: string }>;
    errors: Array<{ id: string; source: string; severity: string; message: string; status: string; createdAt: string }>;
    liveRequests: Array<{ id: string; method: string; path: string; statusCode: number; latencyMs: number }>;
  };
  note: string;
};

const icons: Record<string, typeof Server> = {
  node: Server,
  postgresql: Database,
  'firebase-auth': ShieldCheck,
  firestore: Flame,
  'firebase-rtdb': Radio,
  'firebase-storage': FolderArchive,
  python: Code2,
  native: Cpu,
  java: Layers3,
  automation: Workflow,
};

export default function DeveloperDashboardPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [latencyHistory, setLatencyHistory] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    setRefreshing(true);
    try {
      const res = await apiRequest<Overview>('developer/overview');
      setData(res);
      setLatencyHistory((prev) => [...prev.slice(-14), res.performance.apiResponseTimeMs]);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load command centre telemetry.');
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="COMMAND CENTRE / GLOBAL SYSTEM HEALTH"
        title="Developer Dashboard"
        description="Real-time technical infrastructure, multi-engine probes, API telemetry, database latency, and incident readiness."
        action={
          <div className="heading-actions">
            <Link href="/developer/copilot" className="secondary-button">
              <Bot size={15} />
              AI Ops Copilot
            </Link>
            <Link href="/developer/alerts" className="secondary-button">
              <AlertTriangle size={15} />
              Incidents ({data?.summary.activeIncidents ?? 0})
            </Link>
            <button className="primary-button" onClick={() => void load()} disabled={refreshing}>
              <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
              {refreshing ? 'Probing…' : 'Probe systems'}
            </button>
          </div>
        }
      />

      {error ? <ErrorCard message={error} /> : null}
      {!data && !error ? <LoadingCard label="Probing Node.js, PostgreSQL, Firebase, and configured engines" /> : null}

      {data ? (
        <>
          <section className="glass-card environment-banner">
            <div className="environment-mark"><Terminal size={21} /></div>
            <div>
              <div className="eyebrow">GLOBAL SYSTEM HEALTH CENTRE</div>
              <h2>{data.application.name} · v{data.application.version} ({data.application.environment})</h2>
              <p>
                Availability {data.summary.availabilityPct}% · Uptime {data.application.uptimeSeconds ?? 0}s · Node {data.application.nodeVersion ?? 'v22'}
                {data.firebase?.projectId ? ` · Firebase ${data.firebase.projectId}` : ''}
                {data.summary.latestDeployment ? ` · Latest release ${data.summary.latestDeployment.version} (${data.summary.latestDeployment.status})` : ''}
              </p>
            </div>
            <StatusBadge status={data.summary.overallHealth === 'HEALTHY' ? 'healthy' : 'unavailable'} />
          </section>

          <div className="stats-grid">
            <StatCard
              label="Active services"
              value={`${data.summary.activeServices}/${data.summary.totalServices}`}
              detail={`${data.summary.offlineServices} offline · ${data.summary.unconfiguredServices} unconfigured`}
              icon={<CheckCircle2 size={19} />}
              tone="mint"
            />
            <StatCard
              label="API latency (avg / p95)"
              value={`${data.performance.apiResponseTimeMs} ms`}
              detail={`p95 ${data.performance.p95LatencyMs} ms · ${data.performance.requestsPerMinute} req/min`}
              icon={<Activity size={19} />}
              tone="blue"
            />
            <StatCard
              label="PostgreSQL latency"
              value={data.performance.dbQueryLatencyMs !== null ? `${data.performance.dbQueryLatencyMs} ms` : 'ERR'}
              detail={`Error rate ${data.performance.errorRatePct}%`}
              icon={<Database size={19} />}
              tone="violet"
            />
            <StatCard
              label="Active incidents & jobs"
              value={data.summary.activeIncidents}
              detail={`${data.summary.failedJobs} failed background jobs`}
              icon={<AlertTriangle size={19} />}
              tone="amber"
            />
          </div>

          <div className="content-grid two-columns">
            <section className="glass-card content-card">
              <div className="section-title-row">
                <div>
                  <div className="eyebrow">PERFORMANCE TELEMETRY</div>
                  <h2>Host &amp; runtime resource utilisation</h2>
                  <p>Measured directly from the running Node.js host OS and process metrics.</p>
                </div>
                <Cpu size={19} className="section-title-icon" />
              </div>
              <div style={{ display: 'grid', gap: 13 }}>
                <MeterBar label="CPU Load" value={data.performance.cpuUsagePct} />
                <MeterBar label={`RAM (${data.performance.ramUsedMb} / ${data.performance.ramTotalMb} MB)`} value={data.performance.ramUsagePct} />
                <MeterBar label={`Disk (${data.performance.diskUsedGb} / ${data.performance.diskTotalGb} GB)`} value={data.performance.diskUsagePct} />
              </div>
              <div style={{ marginTop: 18 }}>
                <div className="eyebrow" style={{ marginBottom: 6 }}>API RESPONSE TIME TREND (MS)</div>
                <SparklineSvg values={latencyHistory} stroke="#22d3ee" />
              </div>
            </section>

            <section className="glass-card content-card">
              <div className="section-title-row">
                <div>
                  <div className="eyebrow">SAFE OPERATIONS CENTRE</div>
                  <h2>Authorized engineering controls</h2>
                  <p>Direct technical workflows protected by RBAC, confirmation gates, and audit logging.</p>
                </div>
                <Rocket size={19} className="section-title-icon" />
              </div>
              <div className="action-list">
                <Link href="/developer/copilot" className="action-row">
                  <div className="action-icon mint"><Bot size={18} /></div>
                  <div><strong>FUELVERSE AI Ops Copilot</strong><span>Read-only root cause analysis, telemetry Q&amp;A &amp; technical reports</span></div>
                  <ArrowUpRight size={16} />
                </Link>
                <Link href="/developer/integrations" className="action-row">
                  <div className="action-icon blue"><Plug size={18} /></div>
                  <div><strong>Integration Hub &amp; Event Mesh</strong><span>Connect GitHub, Docker, OpenTelemetry, queues &amp; hardware bridges</span></div>
                  <ArrowUpRight size={16} />
                </Link>
                <Link href="/developer/engines" className="action-row">
                  <div className="action-icon mint"><Cpu size={18} /></div>
                  <div><strong>Engine Control Centre</strong><span>Probe, configure, and signal Python, Native, Java, Node</span></div>
                  <ArrowUpRight size={16} />
                </Link>
                <Link href="/developer/databases" className="action-row">
                  <div className="action-icon blue"><Database size={18} /></div>
                  <div><strong>PostgreSQL &amp; Query Analyzer</strong><span>Inspect tables, schemas, indexes, and EXPLAIN plans</span></div>
                  <ArrowUpRight size={16} />
                </Link>
                <Link href="/developer/backups" className="action-row">
                  <div className="action-icon mint"><Server size={18} /></div>
                  <div><strong>Backup &amp; Disaster Recovery</strong><span>Create verified snapshots and execute approved restores</span></div>
                  <ArrowUpRight size={16} />
                </Link>
                <Link href="/developer/deployments" className="action-row">
                  <div className="action-icon blue"><Rocket size={18} /></div>
                  <div><strong>Deployment &amp; Release Centre</strong><span>Approval-gated production releases and rollbacks</span></div>
                  <ArrowUpRight size={16} />
                </Link>
              </div>
            </section>
          </div>

          <section className="glass-card content-card">
            <div className="section-title-row">
              <div>
                <div className="eyebrow">ENGINE &amp; SERVICE MATRIX</div>
                <h2>Live service probe status</h2>
                <p>Health status across core runtime, PostgreSQL, Firebase, and optional processing engines.</p>
              </div>
              <Gauge size={19} className="section-title-icon" />
            </div>
            <div className="service-grid">
              {data.checks.map((service) => {
                const Icon = icons[service.key] ?? Gauge;
                return (
                  <section className="glass-card service-card" key={service.key}>
                    <div className="service-card-top">
                      <div className={`service-icon ${service.status}`}><Icon size={18} /></div>
                      <StatusBadge status={service.status} />
                    </div>
                    <h3>{service.label}</h3>
                    <p>{service.detail ?? 'No additional service details.'}</p>
                    <div className="service-card-foot">
                      <span>{service.configured ? 'Configured' : 'Awaiting config'}</span>
                      {service.latencyMs !== undefined ? <strong className="mono">{service.latencyMs} ms</strong> : null}
                    </div>
                  </section>
                );
              })}
            </div>
          </section>

          <div className="content-grid two-columns">
            <section className="glass-card content-card table-panel">
              <div className="section-title-row">
                <div><div className="eyebrow">RECENT ACTIVITIES</div><h2>Technical audit stream</h2><p>Latest security, config, and deployment actions.</p></div>
                <Terminal size={18} className="section-title-icon" />
              </div>
              {data.recentActivities.audits.length === 0 ? (
                <div className="inline-empty">No recent technical audit events recorded yet.</div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Action</th><th>Entity</th><th>Time</th></tr></thead>
                    <tbody>
                      {data.recentActivities.audits.map((a) => (
                        <tr key={a.id}>
                          <td><StatusBadge status={a.action} /></td>
                          <td>{a.entityType}</td>
                          <td className="mono">{new Date(a.createdAt).toLocaleTimeString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="glass-card content-card table-panel">
              <div className="section-title-row">
                <div><div className="eyebrow">LIVE REQUEST BUFFER</div><h2>Recent API calls</h2><p>Captured in-memory from the NestJS telemetry middleware.</p></div>
                <Activity size={18} className="section-title-icon" />
              </div>
              {data.recentActivities.liveRequests.length === 0 ? (
                <div className="inline-empty">No API requests recorded in this process yet.</div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Method</th><th>Endpoint</th><th>Status</th><th>Latency</th></tr></thead>
                    <tbody>
                      {data.recentActivities.liveRequests.map((r) => (
                        <tr key={r.id}>
                          <td><strong className="mono">{r.method}</strong></td>
                          <td className="mono">{r.path}</td>
                          <td><StatusBadge status={r.statusCode >= 500 ? 'unavailable' : 'healthy'} /> <span className="mono">{r.statusCode}</span></td>
                          <td className="mono">{r.latencyMs} ms</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <div className="data-note"><ShieldCheck size={15} /><span>{data.note}</span></div>
        </>
      ) : null}
    </div>
  );
}
