'use client';

import { useEffect, useState } from 'react';
import { Activity, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';

type SystemOverview = {
  generatedAt: string;
  application: { name: string; version: string; environment: string; nodeVersion: string; uptimeSeconds: number };
  summary: {
    totalServices: number;
    activeServices: number;
    offlineServices: number;
    degradedServices: number;
    availabilityPct: number;
    overallHealth: string;
    activeIncidents: number;
  };
  checks: Array<{ key: string; label: string; category?: string; status: string; configured: boolean; latencyMs?: number; detail?: string }>;
};

export default function DeveloperSystemOverviewPage() {
  const [data, setData] = useState<SystemOverview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<SystemOverview>('developer/overview'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load system overview.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="OVERVIEW / SYSTEM OVERVIEW"
        title="System health matrix"
        description="Complete service inventory, runtime availability, version metadata, and configured health probes."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Loading system overview" /> : null}
      {data ? (
        <>
          <div className="stats-grid">
            <StatCard label="Overall health" value={data.summary.overallHealth} detail={`Availability ${data.summary.availabilityPct}%`} icon={<ShieldCheck size={19} />} tone="mint" />
            <StatCard label="Total services" value={data.summary.totalServices} detail={`${data.summary.activeServices} active`} icon={<Activity size={19} />} tone="blue" />
            <StatCard label="Offline / degraded" value={data.summary.offlineServices + data.summary.degradedServices} detail={`${data.summary.activeIncidents} open incidents`} icon={<Activity size={19} />} tone="amber" />
            <StatCard label="Version" value={`v${data.application.version}`} detail={`${data.application.environment} · ${data.application.nodeVersion}`} icon={<Activity size={19} />} tone="violet" />
          </div>
          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">SERVICE REGISTRY</div><h2>All monitored services</h2></div></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Service</th><th>Category</th><th>Status</th><th>Configured</th><th>Latency</th><th>Diagnostic detail</th></tr></thead>
                <tbody>
                  {data.checks.map((c) => (
                    <tr key={c.key}>
                      <td><strong>{c.label}</strong><span className="table-subline mono">{c.key}</span></td>
                      <td>{c.category ?? 'CORE'}</td>
                      <td><StatusBadge status={c.status} /></td>
                      <td>{c.configured ? 'Yes' : 'No'}</td>
                      <td className="mono">{c.latencyMs !== undefined ? `${c.latencyMs} ms` : '—'}</td>
                      <td>{c.detail}</td>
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
