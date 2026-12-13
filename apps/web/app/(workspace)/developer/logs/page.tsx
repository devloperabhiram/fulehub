'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, Terminal } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';
import { DetailDrawer, ExportCsvButton } from '@/components/enterprise-ui';

type ErrorLog = {
  id: string;
  source: string;
  severity: string;
  errorCode: string | null;
  message: string;
  stackTrace: string | null;
  endpoint: string | null;
  status: string;
  occurrenceCount: number;
  createdAt: string;
};

type LogsPayload = {
  errors: ErrorLog[];
  apiLogs: Array<{ id: string; method: string; path: string; statusCode: number; latencyMs: number; createdAt: string }>;
};

export default function DeveloperLogsPage() {
  const [data, setData] = useState<LogsPayload | null>(null);
  const [source, setSource] = useState('');
  const [selected, setSelected] = useState<ErrorLog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const qs = source ? `?source=${encodeURIComponent(source)}` : '';
      setData(await apiRequest<LogsPayload>(`developer/logs${qs}`));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load logs.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [source]);

  async function setStatus(id: string, status: string) {
    try {
      await apiRequest(`developer/logs/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="ENGINEERING / LOGS & ERROR MANAGEMENT"
        title="Logs & Error Tracking"
        description="Unified error inspection, stack traces, API request logs, severity classification, and resolution tracking."
        action={
          <div className="heading-actions">
            <select className="compact-search-input" value={source} onChange={(e) => setSource(e.target.value)} style={{ minWidth: 150 }}>
              <option value="">All sources</option>
              <option value="API">API</option>
              <option value="DATABASE">Database</option>
              <option value="AUTH">Auth</option>
              <option value="PYTHON">Python</option>
              <option value="NATIVE">Native</option>
              <option value="JAVA">Java</option>
            </select>
            <ExportCsvButton filename="fuelverse-error-logs.csv" rows={data?.errors ?? []} />
            <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>
          </div>
        }
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Loading error & request logs" /> : null}
      {data ? (
        <div className="content-grid two-columns">
          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">ERROR STREAM</div><h2>Captured errors</h2></div><Terminal size={18} className="section-title-icon" /></div>
            {data.errors.length === 0 ? <div className="inline-empty">No captured errors in PostgreSQL.</div> : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Source</th><th>Severity</th><th>Message</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    {data.errors.map((e) => (
                      <tr key={e.id}>
                        <td className="mono">{e.source}</td>
                        <td><StatusBadge status={e.severity} /></td>
                        <td><strong>{e.message}</strong><span className="table-subline mono">{e.endpoint ?? '—'}</span></td>
                        <td><StatusBadge status={e.status} /></td>
                        <td>
                          <div className="table-actions">
                            <button className="text-action" onClick={() => setSelected(e)}>Trace</button>
                            {e.status !== 'RESOLVED' ? <button className="text-action" onClick={() => void setStatus(e.id, 'RESOLVED')}>Resolve</button> : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">HTTP ACCESS LOGS</div><h2>Recent API requests</h2></div></div>
            {data.apiLogs.length === 0 ? <div className="inline-empty">No persisted HTTP request logs yet.</div> : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Method</th><th>Path</th><th>Status</th><th>Latency</th></tr></thead>
                  <tbody>
                    {data.apiLogs.map((r) => (
                      <tr key={r.id}>
                        <td className="mono"><strong>{r.method}</strong></td>
                        <td className="mono">{r.path}</td>
                        <td className="mono">{r.statusCode}</td>
                        <td className="mono">{r.latencyMs} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : null}

      <DetailDrawer open={Boolean(selected)} title="Stack Trace & Error Context" subtitle={selected?.source} onClose={() => setSelected(null)}>
        {selected ? (
          <div className="stack-form">
            <div className="snapshot-list">
              <div><span>Severity</span><StatusBadge status={selected.severity} /></div>
              <div><span>Endpoint</span><strong className="mono">{selected.endpoint ?? '—'}</strong></div>
              <div><span>Status</span><StatusBadge status={selected.status} /></div>
              <div><span>Recorded</span><strong className="mono">{new Date(selected.createdAt).toLocaleString()}</strong></div>
            </div>
            <pre className="code-block">{selected.stackTrace || selected.message}</pre>
          </div>
        ) : null}
      </DetailDrawer>
    </div>
  );
}
