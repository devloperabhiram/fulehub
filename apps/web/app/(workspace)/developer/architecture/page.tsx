'use client';

import { useEffect, useState } from 'react';
import { Layers3, Network, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type DependencyGraph = {
  nodes: Array<{ id: string; label: string; layer: string; status: string }>;
  edges: Array<{ from: string; to: string; relation: string }>;
};

export default function DeveloperArchitecturePage() {
  const [graph, setGraph] = useState<DependencyGraph | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setGraph(await apiRequest<DependencyGraph>('developer/tools/dependency-graph'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load architecture topology.');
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
        eyebrow="ENGINEERING & SERVICES / ARCHITECTURE INTELLIGENCE"
        title="Live Service Topology & Architecture"
        description="End-to-end dependency map across Web Console, NestJS API, PostgreSQL, Firebase, Python Analytics, C/C++ Native, and Java Handler Hub."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />

      {error ? <ErrorCard message={error} /> : null}
      {loading && !graph ? <LoadingCard label="Mapping FUELVERSE service topology" /> : null}

      {graph ? (
        <>
          <section className="glass-card content-card">
            <div className="section-title-row"><div><div className="eyebrow">SERVICE TOPOLOGY</div><h2>Interactive architecture nodes</h2></div><Layers3 size={18} className="section-title-icon" /></div>
            <div className="topology-grid">
              {graph.nodes.map((node) => (
                <div key={node.id} className="glass-card service-card">
                  <div className="service-card-top">
                    <span className="eyebrow">{node.layer}</span>
                    <StatusBadge status={node.status} />
                  </div>
                  <h3>{node.label}</h3>
                  <p className="mono">{node.id}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">SERVICE COMMUNICATION</div><h2>Dependency links &amp; protocols</h2></div><Network size={18} className="section-title-icon" /></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Source</th><th>Target</th><th>Protocol / Responsibility</th></tr></thead>
                <tbody>
                  {graph.edges.map((edge, idx) => (
                    <tr key={`${edge.from}-${edge.to}-${idx}`}>
                      <td className="mono"><strong>{edge.from}</strong></td>
                      <td className="mono"><strong>{edge.to}</strong></td>
                      <td>{edge.relation}</td>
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
