'use client';

import { useEffect, useState } from 'react';
import { Activity, Cpu, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';
import { BarChartSvg, MeterBar, SparklineSvg } from '@/components/enterprise-ui';

type ObservabilityPayload = {
  percentiles: { avgMs: number; p50Ms: number; p95Ms: number; p99Ms: number; errorBudgetRemainingPct: number };
  memoryProfile: { rssMb: number; heapUsedMb: number; heapTotalMb: number };
  traces: Array<{ id: string; traceId?: string; method: string; path: string; statusCode: number; latencyMs: number; timestamp: string }>;
  anomalies: Array<{ metric: string; severity: string; detail: string }>;
  sloMetrics: Array<{ key: string; name: string; targetPct: string | number; currentPct: number; observedLatencyMs: number; status: string }>;
};

type Overview = {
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
  checks: Array<{ key: string; label: string; latencyMs?: number }>;
};

export default function DeveloperMonitoringPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [obs, setObs] = useState<ObservabilityPayload | null>(null);
  const [cpuSeries, setCpuSeries] = useState<number[]>([]);
  const [ramSeries, setRamSeries] = useState<number[]>([]);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    try {
      const [res, obsRes] = await Promise.all([
        apiRequest<Overview>('developer/overview'),
        apiRequest<ObservabilityPayload>('developer/observability').catch(() => null),
      ]);
      setData(res);
      if (obsRes) setObs(obsRes);
      setCpuSeries((p) => [...p.slice(-19), res.performance.cpuUsagePct]);
      setRamSeries((p) => [...p.slice(-19), res.performance.ramUsagePct]);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Monitoring probe failed.');
    }
  }

  useEffect(() => {
    void load();
    if (!autoRefresh) return;
    const timer = setInterval(() => void load(), 8000);
    return () => clearInterval(timer);
  }, [autoRefresh]);

  const serviceLatencies = (data?.checks ?? [])
    .filter((c) => typeof c.latencyMs === 'number')
    .map((c) => ({ label: c.key.slice(0, 10), value: c.latencyMs ?? 0 }));

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="OVERVIEW / MONITORING & DIAGNOSTICS"
        title="Real-time monitoring"
        description="Live CPU, memory, disk, API response latency, database latency, and error-rate diagnostics."
        action={
          <div className="heading-actions">
            <button className="secondary-button" onClick={() => setAutoRefresh((v) => !v)}>
              <Activity size={15} />
              {autoRefresh ? 'Auto-refresh: ON (8s)' : 'Auto-refresh: PAUSED'}
            </button>
            <button className="primary-button" onClick={() => void load()}>
              <RefreshCw size={15} />Sample now
            </button>
          </div>
        }
      />
      {error ? <ErrorCard message={error} /> : null}
      {!data && !error ? <LoadingCard label="Sampling live telemetry" /> : null}
      {data ? (
        <>
          <div className="stats-grid">
            <StatCard label="CPU load" value={`${data.performance.cpuUsagePct}%`} detail="Host 1-min load ratio" icon={<Cpu size={19} />} tone="mint" />
            <StatCard label="RAM usage" value={`${data.performance.ramUsagePct}%`} detail={`${data.performance.ramUsedMb} / ${data.performance.ramTotalMb} MB`} icon={<Activity size={19} />} tone="blue" />
            <StatCard label="Requests / min" value={data.performance.requestsPerMinute} detail={`Avg ${data.performance.apiResponseTimeMs} ms · p95 ${data.performance.p95LatencyMs} ms`} icon={<Activity size={19} />} tone="violet" />
            <StatCard label="Error rate" value={`${data.performance.errorRatePct}%`} detail={`DB latency ${data.performance.dbQueryLatencyMs ?? '—'} ms`} icon={<Activity size={19} />} tone="amber" />
          </div>

          <div className="content-grid two-columns">
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">CPU &amp; MEMORY TIME SERIES</div><h2>Live telemetry trend</h2></div></div>
              <div style={{ display: 'grid', gap: 16 }}>
                <div>
                  <div className="eyebrow" style={{ marginBottom: 6 }}>CPU UTILISATION (%)</div>
                  <SparklineSvg values={cpuSeries} stroke="#22d3ee" />
                </div>
                <div>
                  <div className="eyebrow" style={{ marginBottom: 6 }}>RAM UTILISATION (%)</div>
                  <SparklineSvg values={ramSeries} stroke="#34d399" />
                </div>
              </div>
            </section>
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">SERVICE PROBE LATENCIES</div><h2>Measured probe latency (ms)</h2></div></div>
              <BarChartSvg items={serviceLatencies} color="#22d3ee" />
              <div style={{ marginTop: 18, display: 'grid', gap: 10 }}>
                <MeterBar label="Disk utilisation" value={data.performance.diskUsagePct} />
              </div>
            </section>
          </div>

          {obs ? (
            <>
              <div className="stats-grid">
                <StatCard label="P50 / P95 / P99 Latency" value={`${obs.percentiles.p50Ms} / ${obs.percentiles.p95Ms} / ${obs.percentiles.p99Ms} ms`} detail={`Avg ${obs.percentiles.avgMs} ms`} icon={<Activity size={19} />} tone="mint" />
                <StatCard label="Error Budget Remaining" value={`${obs.percentiles.errorBudgetRemainingPct}%`} detail="Rolling SLA headroom" icon={<Activity size={19} />} tone="blue" />
                <StatCard label="Node Heap / RSS" value={`${obs.memoryProfile.heapUsedMb} MB`} detail={`RSS ${obs.memoryProfile.rssMb} MB / Heap Total ${obs.memoryProfile.heapTotalMb} MB`} icon={<Cpu size={19} />} tone="violet" />
                <StatCard label="Active Anomalies" value={obs.anomalies.length} detail={obs.anomalies[0]?.detail ?? 'Within baseline'} icon={<Activity size={19} />} tone="amber" />
              </div>

              <div className="dev-two-col">
                <section className="glass-card content-card table-panel">
                  <div className="section-title-row"><div><div className="eyebrow">SLO / SLI / SLA TRACKING</div><h2>Service Level Objectives</h2></div></div>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead><tr><th>Objective</th><th>Target</th><th>Current</th><th>Latency</th><th>Budget</th></tr></thead>
                      <tbody>
                        {obs.sloMetrics.map((s) => (
                          <tr key={s.key}>
                            <td><strong>{s.name}</strong><span className="table-subline mono">{s.key}</span></td>
                            <td className="mono">{s.targetPct}%</td>
                            <td className="mono">{s.currentPct}%</td>
                            <td className="mono">{s.observedLatencyMs} ms</td>
                            <td><StatusBadge status={s.status === 'WITHIN_BUDGET' ? 'healthy' : 'unavailable'} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="glass-card content-card table-panel">
                  <div className="section-title-row"><div><div className="eyebrow">DISTRIBUTED TRACE CORRELATION</div><h2>Recent request traces</h2></div></div>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead><tr><th>Trace ID</th><th>Endpoint</th><th>Status</th><th>Latency</th></tr></thead>
                      <tbody>
                        {obs.traces.slice(0, 12).map((t) => (
                          <tr key={t.id}>
                            <td className="mono"><strong>{t.traceId ?? t.id.slice(0, 10)}</strong></td>
                            <td className="mono">{t.method} {t.path}</td>
                            <td><StatusBadge status={t.statusCode >= 500 ? 'unavailable' : 'healthy'} /> <span className="mono">{t.statusCode}</span></td>
                            <td className="mono">{t.latencyMs} ms</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
