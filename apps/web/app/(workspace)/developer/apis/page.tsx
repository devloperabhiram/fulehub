'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Network, Play, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type ApiOverview = {
  routes: Array<{ method: string; path: string; auth: string; scope: string }>;
  liveMetrics: {
    totalRequests: number;
    totalErrors: number;
    requestsPerMinute: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
    errorRatePct: number;
    recentRequests: Array<{ id: string; method: string; path: string; statusCode: number; latencyMs: number; timestamp: string }>;
  };
  securityControls: { helmetEnabled: boolean; validationPipeStrict: boolean; corsOrigin: string; jwtAlgorithm: string };
};

export default function DeveloperApisPage() {
  const [data, setData] = useState<ApiOverview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [method, setMethod] = useState<'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'>('GET');
  const [path, setPath] = useState('/api/health/ready');
  const [bodyJson, setBodyJson] = useState('');
  const [testResult, setTestResult] = useState<{ statusCode: number; ok: boolean; latencyMs: number; redacted?: boolean; response: unknown } | null>(null);
  const [testing, setTesting] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<ApiOverview>('developer/apis'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load API overview.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function runTest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTesting(true);
    setError('');
    try {
      const res = await apiRequest<{ statusCode: number; ok: boolean; latencyMs: number; redacted?: boolean; response: unknown }>('developer/apis/test', {
        method: 'POST',
        body: JSON.stringify({ method, path, ...(!['GET', 'DELETE'].includes(method) && bodyJson.trim() ? { bodyJson } : {}) }),
      });
      setTestResult(res);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'API console test failed.');
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="ENGINEERING / BACKEND & API MANAGEMENT"
        title="Backend & API Console"
        description="Explore registered endpoints, inspect real-time latency and error rates, and run authenticated API tests."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Loading API telemetry" /> : null}
      {data ? (
        <>
          <div className="content-grid two-columns">
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">API TESTING CONSOLE</div><h2>Live endpoint probe</h2><p>Dispatches authenticated requests against internal <code>/api/*</code> routes.</p></div><Play size={18} className="section-title-icon" /></div>
              <form onSubmit={runTest} className="stack-form">
                <div className="form-two-col">
                  <Field label="HTTP Method">
                    <select value={method} onChange={(e) => setMethod(e.target.value as 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE')}>
                      <option value="GET">GET</option>
                      <option value="POST">POST</option>
                      <option value="PATCH">PATCH</option>
                      <option value="PUT">PUT</option>
                      <option value="DELETE">DELETE</option>
                    </select>
                  </Field>
                  <Field label="Endpoint path"><input className="mono" value={path} onChange={(e) => setPath(e.target.value)} placeholder="/api/health/ready" required /></Field>
                </div>
                {!['GET', 'DELETE'].includes(method) ? (
                  <Field label="JSON payload (optional)"><textarea rows={3} className="mono" value={bodyJson} onChange={(e) => setBodyJson(e.target.value)} placeholder='{"key":"value"}' /></Field>
                ) : null}
                <button className="primary-button" type="submit" disabled={testing}>{testing ? 'Sending request…' : 'Execute API probe'}</button>
              </form>
              {testResult ? (
                <div style={{ marginTop: 14, display: 'grid', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                    <span>Status: <StatusBadge status={testResult.ok ? 'healthy' : 'unavailable'} /> <strong className="mono">{testResult.statusCode}</strong></span>
                    <span className="mono">{testResult.latencyMs} ms</span>
                  </div>
                  <pre className="code-block">{JSON.stringify(testResult.response, null, 2)}</pre>
                </div>
              ) : null}
            </section>

            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">API SECURITY &amp; TELEMETRY</div><h2>Runtime posture</h2></div><ShieldCheck size={18} className="section-title-icon" /></div>
              <div className="snapshot-list">
                <div><span>Total observed requests</span><strong className="mono">{data.liveMetrics.totalRequests}</strong></div>
                <div><span>Requests per minute</span><strong className="mono">{data.liveMetrics.requestsPerMinute}</strong></div>
                <div><span>Average / p95 latency</span><strong className="mono">{data.liveMetrics.avgLatencyMs} / {data.liveMetrics.p95LatencyMs} ms</strong></div>
                <div><span>Error rate (5xx)</span><strong className="mono">{data.liveMetrics.errorRatePct}%</strong></div>
                <div><span>Helmet &amp; strict DTO validation</span><StatusBadge status="healthy" /></div>
                <div><span>CORS allowlist</span><strong className="mono">{data.securityControls.corsOrigin}</strong></div>
              </div>
            </section>
          </div>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">ENDPOINT EXPLORER</div><h2>Registered FUELVERSE routes</h2></div><Network size={18} className="section-title-icon" /></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Method</th><th>Path</th><th>Authorization</th><th>Responsibility</th><th>Try</th></tr></thead>
                <tbody>
                  {data.routes.map((r) => (
                    <tr key={`${r.method}-${r.path}`}>
                      <td><strong className="mono">{r.method}</strong></td>
                      <td className="mono">{r.path}</td>
                      <td><StatusBadge status={r.auth} /></td>
                      <td>{r.scope}</td>
                      <td><button className="text-action" onClick={() => { setMethod(r.method === 'POST' ? 'POST' : 'GET'); setPath(r.path); }}>Load</button></td>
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
