'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type ExceptionRow = {
  id: string;
  exceptionCode: string;
  category: string;
  severity: string;
  status: 'OPEN' | 'UNDER_REVIEW' | 'AWAITING_APPROVAL' | 'RESOLVED' | 'CLOSED';
  title: string;
  varianceValue: number;
  resolutionNotes: string | null;
  createdAt: string;
};

export default function BusinessExceptionsPage() {
  const [items, setItems] = useState<ExceptionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setItems(await apiRequest<ExceptionRow[]>('business/exceptions'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load exceptions.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function updateStatus(id: string, status: ExceptionRow['status']) {
    const note = status === 'RESOLVED' || status === 'CLOSED' ? window.prompt('Resolution notes:') ?? '' : '';
    try {
      await apiRequest(`business/exceptions/${id}`, { method: 'PATCH', body: JSON.stringify({ status, ...(note ? { resolutionNotes: note } : {}) }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update exception.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="RISK & EXCEPTION INTELLIGENCE"
        title="Central Exception Centre"
        description="Investigate stock variances, cash differences, duplicate statements, and overdue credit with evidence and resolution workflows. Never automatically accuses employees."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !items.length ? <LoadingCard label="Loading exception cases" /> : null}

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">EXCEPTION QUEUE</div><h2>Tracked cases ({items.length})</h2></div><ShieldAlert size={18} /></div>
        {items.length === 0 ? <div className="inline-empty">No exceptions raised. Variances exceeding thresholds appear here automatically.</div> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Exception</th><th>Category</th><th>Severity</th><th>Variance</th><th>Status</th><th>Workflow</th></tr></thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td><strong>{item.title}</strong><span className="table-subline mono">{item.exceptionCode} · {item.resolutionNotes || 'Awaiting review'}</span></td>
                    <td>{item.category}</td>
                    <td><StatusBadge status={item.severity} /></td>
                    <td className="mono">{item.varianceValue}</td>
                    <td><StatusBadge status={item.status === 'RESOLVED' || item.status === 'CLOSED' ? 'healthy' : 'warning'} /></td>
                    <td>
                      <select
                        value={item.status}
                        onChange={(e) => void updateStatus(item.id, e.target.value as ExceptionRow['status'])}
                        style={{ padding: '4px 8px', borderRadius: 8, fontSize: 10 }}
                      >
                        <option value="OPEN">OPEN</option>
                        <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                        <option value="AWAITING_APPROVAL">AWAITING_APPROVAL</option>
                        <option value="RESOLVED">RESOLVED</option>
                        <option value="CLOSED">CLOSED</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
