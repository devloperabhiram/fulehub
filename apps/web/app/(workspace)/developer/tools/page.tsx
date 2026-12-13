'use client';

import { useEffect, useState } from 'react';
import { Download, Network, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type DependencyGraph = {
  nodes: Array<{ id: string; label: string; layer: string; status: string }>;
  edges: Array<{ from: string; to: string; relation: string }>;
};

export default function DeveloperToolsPage() {
  const [graph, setGraph] = useState<DependencyGraph | null>(null);
  const [overview, setOverview] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [g, ov] = await Promise.all([
        apiRequest<DependencyGraph>('developer/tools/dependency-graph'),
        apiRequest<Record<string, unknown>>('developer/overview'),
      ]);
      setGraph(g);
      setOverview(ov);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load developer tools.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  function downloadDiagnosticBundle() {
    if (!overview) return;
    const blob = new Blob([JSON.stringify({ generatedAt: new Date().toISOString(), graph, overview }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fuelverse-diagnostics-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="OPERATIONS / ADVANCED DEVELOPER TOOLS"
        title="Architecture Dependency Map & Diagnostics"
        description="Inspect service-to-database dependencies, compatibility posture, and export full diagnostic snapshots."
        action={
          <div className="heading-actions">
            <button className="primary-button" onClick={downloadDiagnosticBundle} disabled={!overview}><Download size={15} />Export diagnostic bundle</button>
            <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>
          </div>
        }
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !graph ? <LoadingCard label="Mapping service dependencies" /> : null}
      {graph ? (
        <div className="content-grid two-columns">
          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">ARCHITECTURE NODES</div><h2>Service topology</h2></div><Network size={18} className="section-title-icon" /></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Node</th><th>Layer</th><th>Status</th></tr></thead>
                <tbody>
                  {graph.nodes.map((n) => (
                    <tr key={n.id}>
                      <td><strong>{n.label}</strong><span className="table-subline mono">{n.id}</span></td>
                      <td className="mono">{n.layer}</td>
                      <td><StatusBadge status={n.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">DEPENDENCY EDGES</div><h2>Service communication links</h2></div></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Source</th><th>Target</th><th>Protocol / Relation</th></tr></thead>
                <tbody>
                  {graph.edges.map((e, i) => (
                    <tr key={`${e.from}-${e.to}-${i}`}>
                      <td className="mono"><strong>{e.from}</strong></td>
                      <td className="mono"><strong>{e.to}</strong></td>
                      <td>{e.relation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
