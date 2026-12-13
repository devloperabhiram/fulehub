'use client';

import { useEffect, useState } from 'react';
import { Cpu, Database, DollarSign, Gauge, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { GuardrailBanner } from '@/components/developer-ui';
import { MeterBar } from '@/components/enterprise-ui';
import { ErrorCard, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';

type CapacityPayload = {
  generatedAt: string;
  resources: {
    ramUsedMb: number;
    ramTotalMb: number;
    ramPct: number;
    diskUsedGb: number;
    diskTotalGb: number;
    diskPct: number;
    dbSizeMb: number;
    requestsPerMinute: number;
    nodeRssMb?: number;
    nodeHeapMb?: number;
    totalDbRows?: number;
    activeOrganizations?: number;
    registeredEngines?: number;
  };
  forecasts: Array<{ metric: string; current: string; projected30d: string; risk: string; recommendation: string }>;
  billingIntegration: {
    connected: boolean;
    note: string;
    measuredFootprint: Array<{ resource: string; value: string }>;
  };
};

export default function DeveloperCapacityPage() {
  const [data, setData] = useState<CapacityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<CapacityPayload>('developer/capacity'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load capacity telemetry.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SECURITY & RELIABILITY / CAPACITY TELEMETRY"
        title="Live Capacity & Resource Footprint"
        description="Real-time memory, disk, Node.js process heap, and PostgreSQL storage telemetry measured directly from the host and database."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />

      <GuardrailBanner
        title="Financial Data Separation & Zero Fabricated Estimates"
        detail="Only measured hardware, runtime, and PostgreSQL storage metrics are displayed here; external cloud billing requires a live billing integration."
      />

      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Sampling live resource footprint" /> : null}

      {data ? (
        <>
          <div className="stats-grid">
            <StatCard label="Memory utilization" value={`${data.resources.ramPct}%`} detail={`${data.resources.ramUsedMb} / ${data.resources.ramTotalMb} MB`} icon={<Cpu size={19} />} tone="mint" />
            <StatCard label="Disk utilization" value={`${data.resources.diskPct}%`} detail={`${data.resources.diskUsedGb} / ${data.resources.diskTotalGb} GB`} icon={<Gauge size={19} />} tone="blue" />
            <StatCard label="PostgreSQL size" value={`${data.resources.dbSizeMb} MB`} detail={`${(data.resources.totalDbRows ?? 0).toLocaleString()} live rows`} icon={<Database size={19} />} tone="violet" />
            <StatCard label="Cloud billing" value={data.billingIntegration.connected ? 'Connected' : 'Not connected'} detail={`${data.resources.activeOrganizations ?? 0} active orgs`} icon={<DollarSign size={19} />} tone="amber" />
          </div>

          <div className="dev-two-col">
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">RESOURCE HEADROOM</div><h2>Current utilisation</h2></div></div>
              <div style={{ display: 'grid', gap: 14 }}>
                <MeterBar label="Host RAM" value={data.resources.ramPct} />
                <MeterBar label="Host Disk" value={data.resources.diskPct} />
              </div>
            </section>

            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">MEASURED INFRASTRUCTURE FOOTPRINT</div><h2>Runtime &amp; storage consumption</h2></div></div>
              <div className="snapshot-list">
                {data.billingIntegration.measuredFootprint.map((s) => (
                  <div key={s.resource}>
                    <span>{s.resource}</span>
                    <strong className="mono">{s.value}</strong>
                  </div>
                ))}
              </div>
              <p className="muted-copy" style={{ marginTop: 10 }}>{data.billingIntegration.note}</p>
            </section>
          </div>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">LIVE RESOURCE OBSERVATIONS</div><h2>Capacity health &amp; runtime checks</h2></div></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Metric</th><th>Current</th><th>Measured Detail</th><th>Risk</th><th>Recommendation</th></tr></thead>
                <tbody>
                  {data.forecasts.map((f) => (
                    <tr key={f.metric}>
                      <td><strong>{f.metric}</strong></td>
                      <td className="mono">{f.current}</td>
                      <td className="mono">{f.projected30d}</td>
                      <td><StatusBadge status={f.risk === 'LOW' ? 'healthy' : f.risk === 'MEDIUM' ? 'warning' : 'unavailable'} /></td>
                      <td>{f.recommendation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
