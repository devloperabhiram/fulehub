'use client';

import { useEffect, useState } from 'react';
import { FlaskConical, Play, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';

type TestRun = {
  id: string;
  suiteName: string;
  suiteType: string;
  status: string;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  coveragePct: number;
  durationMs: number;
  summary: string | null;
  createdAt: string;
};

const SUITES = ['UNIT', 'INTEGRATION', 'E2E', 'CONTRACT', 'SECURITY'] as const;

export default function DeveloperTestingPage() {
  const [runs, setRuns] = useState<TestRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [busySuite, setBusySuite] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setRuns(await apiRequest<TestRun[]>('developer/testing'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load testing intelligence.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function runSuite(suiteType: (typeof SUITES)[number]) {
    setBusySuite(suiteType);
    setError('');
    try {
      await apiRequest('developer/testing/run', {
        method: 'POST',
        body: JSON.stringify({ suiteType }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suite execution failed.');
    } finally {
      setBusySuite(null);
    }
  }

  const latest = runs[0];

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="AUTOMATION & DEVELOPMENT / TESTING INTELLIGENCE"
        title="Testing Intelligence & Quality Gates"
        description="Orchestrate Unit, Integration, E2E, API Contract, and Security Regression checks and track pass/coverage history."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />

      {error ? <ErrorCard message={error} /> : null}

      <div className="stats-grid three-stat-grid">
        <StatCard label="Recorded test runs" value={runs.length} detail="Persisted quality runs" icon={<FlaskConical size={19} />} tone="mint" />
        <StatCard label="Latest passed" value={latest ? `${latest.passedCases}/${latest.totalCases}` : '—'} detail={latest?.suiteName ?? 'Run a suite below'} icon={<Play size={19} />} tone="blue" />
        <StatCard label="Pass rate" value={latest ? `${latest.coveragePct}%` : '—'} detail={latest ? `${latest.durationMs} ms` : 'Awaiting run'} icon={<FlaskConical size={19} />} tone="violet" />
      </div>

      <section className="glass-card content-card">
        <div className="section-title-row"><div><div className="eyebrow">TEST ORCHESTRATION</div><h2>Execute verification suite</h2></div></div>
        <div className="heading-actions">
          {SUITES.map((s) => (
            <button key={s} className="primary-button small-button" disabled={busySuite !== null} onClick={() => void runSuite(s)}>
              <Play size={13} />
              {busySuite === s ? `Running ${s}…` : `Run ${s}`}
            </button>
          ))}
        </div>
      </section>

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">EXECUTION HISTORY</div><h2>Regression &amp; contract reports</h2></div></div>
        {loading && !runs.length ? <LoadingCard label="Loading test history" /> : runs.length === 0 ? <div className="inline-empty">No test runs recorded yet. Trigger a suite above.</div> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Suite</th><th>Type</th><th>Status</th><th>Pass / Fail</th><th>Pass Rate</th><th>Duration</th><th>Summary</th></tr></thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.suiteName}</strong><span className="table-subline mono">{new Date(r.createdAt).toLocaleString()}</span></td>
                    <td className="mono">{r.suiteType}</td>
                    <td><StatusBadge status={r.status === 'PASSED' ? 'healthy' : r.status === 'PARTIAL' ? 'warning' : 'unavailable'} /></td>
                    <td className="mono">{r.passedCases} / {r.failedCases}</td>
                    <td className="mono">{r.coveragePct}%</td>
                    <td className="mono">{r.durationMs} ms</td>
                    <td>{r.summary ?? '—'}</td>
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
