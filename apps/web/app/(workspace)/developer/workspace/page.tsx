'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Code2, GitBranch, Plus, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type WorkspaceTask = {
  id: string;
  title: string;
  taskType: 'ENGINEERING' | 'CODE_REVIEW' | 'ADR' | 'RUNBOOK' | 'PATCH';
  status: 'OPEN' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  branchName: string | null;
  notes: string | null;
  createdAt: string;
};

type VersionInfo = {
  git: { available: boolean; branch?: string; commits?: Array<{ sha: string; author: string; date: string; message: string }> };
};

export default function DeveloperWorkspacePage() {
  const [tasks, setTasks] = useState<WorkspaceTask[]>([]);
  const [gitInfo, setGitInfo] = useState<VersionInfo['git'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    title: '',
    taskType: 'ENGINEERING' as WorkspaceTask['taskType'],
    priority: 'MEDIUM' as WorkspaceTask['priority'],
    branchName: '',
    notes: '',
  });

  async function load() {
    setLoading(true);
    try {
      const [t, v] = await Promise.all([
        apiRequest<WorkspaceTask[]>('developer/workspace-tasks'),
        apiRequest<VersionInfo>('developer/versions'),
      ]);
      setTasks(t);
      setGitInfo(v.git);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load developer workspace.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function createTask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('developer/workspace-tasks', { method: 'POST', body: JSON.stringify(form) });
      setForm({ title: '', taskType: 'ENGINEERING', priority: 'MEDIUM', branchName: '', notes: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task.');
    }
  }

  async function setStatus(id: string, status: WorkspaceTask['status']) {
    setError('');
    try {
      await apiRequest(`developer/workspace-tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update task.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="DEVELOPER ADMINISTRATION / WORKSPACE"
        title="Developer Workspace & Git Activity"
        description="Track engineering tasks, code reviews, ADRs, runbooks, and active Git repository commits."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />

      {error ? <ErrorCard message={error} /> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">NEW ENGINEERING ITEM</div><h2>Create task / ADR / review</h2></div><Plus size={18} className="section-title-icon" /></div>
          <form onSubmit={createTask} className="stack-form">
            <Field label="Title"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Add OpenTelemetry exporter config" required /></Field>
            <div className="form-two-col">
              <Field label="Type">
                <select value={form.taskType} onChange={(e) => setForm({ ...form, taskType: e.target.value as WorkspaceTask['taskType'] })}>
                  <option value="ENGINEERING">Engineering Task</option>
                  <option value="CODE_REVIEW">Code Review</option>
                  <option value="ADR">Architecture Decision (ADR)</option>
                  <option value="RUNBOOK">Runbook</option>
                  <option value="PATCH">Security Patch</option>
                </select>
              </Field>
              <Field label="Priority">
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as WorkspaceTask['priority'] })}>
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </Field>
            </div>
            <Field label="Git branch (optional)"><input className="mono" value={form.branchName} onChange={(e) => setForm({ ...form, branchName: e.target.value })} placeholder="feat/otel-tracing" /></Field>
            <Field label="Notes"><textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
            <button className="primary-button" type="submit"><Code2 size={15} />Create item</button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">ENGINEERING BOARD</div><h2>Active tasks &amp; reviews ({tasks.length})</h2></div></div>
          {loading && !tasks.length ? <LoadingCard label="Loading workspace tasks" /> : tasks.length === 0 ? <div className="inline-empty">No workspace items yet.</div> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Item</th><th>Type</th><th>Priority</th><th>Status</th><th>Update</th></tr></thead>
                <tbody>
                  {tasks.map((t) => (
                    <tr key={t.id}>
                      <td><strong>{t.title}</strong><span className="table-subline mono">{t.branchName || t.notes || 'No branch'}</span></td>
                      <td className="mono">{t.taskType}</td>
                      <td><StatusBadge status={t.priority} /></td>
                      <td><StatusBadge status={t.status === 'DONE' ? 'healthy' : t.status === 'IN_REVIEW' ? 'warning' : 'active'} /></td>
                      <td>
                        <select value={t.status} onChange={(e) => void setStatus(t.id, e.target.value as WorkspaceTask['status'])} style={{ padding: '4px 8px', borderRadius: 8, background: 'rgba(11,16,24,.85)', color: '#e2e8f0', border: '1px solid rgba(34,211,238,.2)', fontSize: 10 }}>
                          <option value="OPEN">OPEN</option>
                          <option value="IN_PROGRESS">IN_PROGRESS</option>
                          <option value="IN_REVIEW">IN_REVIEW</option>
                          <option value="DONE">DONE</option>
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

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">GIT REPOSITORY ACTIVITY</div><h2>{gitInfo?.available ? `Branch: ${gitInfo.branch}` : 'Git history'}</h2></div><GitBranch size={18} className="section-title-icon" /></div>
        {gitInfo?.commits?.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Commit</th><th>Author</th><th>Message</th><th>Date</th></tr></thead>
              <tbody>
                {gitInfo.commits.map((c) => (
                  <tr key={c.sha}>
                    <td className="mono"><strong>{c.sha}</strong></td>
                    <td>{c.author}</td>
                    <td>{c.message}</td>
                    <td className="mono">{c.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="inline-empty">No git commit history available in runtime directory.</div>}
      </section>
    </div>
  );
}
