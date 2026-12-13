'use client';

import { useEffect, useState } from 'react';
import { Play, RefreshCw, Workflow } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type Job = {
  id: string;
  jobKey: string;
  name: string;
  scheduleCron: string;
  queueName: string;
  priority: number;
  isEnabled: boolean;
  lastRunAt: string | null;
  lastStatus: string;
  description: string;
};

type JobRun = {
  id: string;
  jobName: string;
  status: string;
  durationMs: number | null;
  outputSummary: string | null;
  startedAt: string;
};

export default function DeveloperJobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [runs, setRuns] = useState<JobRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const res = await apiRequest<{ jobs: Job[]; runs: JobRun[] }>('developer/jobs');
      setJobs(res.jobs);
      setRuns(res.runs);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load automation jobs.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function runNow(job: Job) {
    setRunningId(job.id);
    setNotice('');
    try {
      const res = await apiRequest<{ durationMs: number; summary: string }>(`developer/jobs/${job.id}/run`, { method: 'POST' });
      setNotice(`${job.name} completed in ${res.durationMs}ms: ${res.summary}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute job.');
    } finally {
      setRunningId(null);
    }
  }

  async function toggle(job: Job) {
    try {
      await apiRequest(`developer/jobs/${job.id}`, { method: 'PATCH', body: JSON.stringify({ isEnabled: !job.isEnabled }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle job.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="ENGINEERING / AUTOMATION & BACKGROUND JOBS"
        title="Automation & Job Queues"
        description="Monitor scheduled cron workers, run diagnostic sweeps immediately, and inspect execution history."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {notice ? <div className="data-note">{notice}</div> : null}

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">SCHEDULED WORKERS</div><h2>Registered jobs</h2></div><Workflow size={18} className="section-title-icon" /></div>
        {loading && !jobs.length ? <LoadingCard label="Loading automation jobs" /> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Job</th><th>Cron</th><th>Queue</th><th>Last status</th><th>State</th><th>Controls</th></tr></thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id}>
                    <td><strong>{j.name}</strong><span className="table-subline">{j.description}</span></td>
                    <td className="mono">{j.scheduleCron}</td>
                    <td>{j.queueName} (P{j.priority})</td>
                    <td><StatusBadge status={j.lastStatus} /></td>
                    <td><StatusBadge status={j.isEnabled ? 'active' : 'suspended'} /></td>
                    <td>
                      <div className="table-actions">
                        <button className="text-action" disabled={runningId === j.id} onClick={() => void runNow(j)}><Play size={12} /> Run now</button>
                        <button className="text-action" onClick={() => void toggle(j)}>{j.isEnabled ? 'Pause' : 'Enable'}</button>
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
        <div className="section-title-row"><div><div className="eyebrow">EXECUTION LOGS</div><h2>Recent job runs</h2></div></div>
        {runs.length === 0 ? <div className="inline-empty">Trigger any job above to record an execution run.</div> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Job</th><th>Status</th><th>Duration</th><th>Output summary</th><th>Started</th></tr></thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.jobName}</strong></td>
                    <td><StatusBadge status={r.status} /></td>
                    <td className="mono">{r.durationMs ?? 0} ms</td>
                    <td>{r.outputSummary ?? '—'}</td>
                    <td className="mono">{new Date(r.startedAt).toLocaleString()}</td>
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
