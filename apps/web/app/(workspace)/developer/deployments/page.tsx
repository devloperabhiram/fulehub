'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Plus, RefreshCw, Rocket, RotateCcw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';
import { ConfirmModal } from '@/components/enterprise-ui';

type Release = {
  id: string;
  version: string;
  environment: 'STAGING' | 'PRODUCTION';
  gitBranch: string;
  commitSha: string | null;
  releaseNotes: string | null;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  backupVerified: boolean;
  rollbackVersion: string | null;
  status: string;
  deployedByName: string | null;
  createdAt: string;
  deployedAt: string | null;
};

export default function DeveloperDeploymentsPage() {
  const [releases, setReleases] = useState<Release[]>([]);
  const [form, setForm] = useState({
    version: '1.0.1',
    environment: 'STAGING' as 'STAGING' | 'PRODUCTION',
    gitBranch: 'main',
    commitSha: '',
    rollbackVersion: '1.0.0',
    releaseNotes: '',
    backupVerified: true,
  });
  const [confirmDeploy, setConfirmDeploy] = useState<Release | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setReleases(await apiRequest<Release[]>('developer/deployments'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load deployment releases.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function createRelease(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('developer/deployments', { method: 'POST', body: JSON.stringify(form) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to queue release.');
    }
  }

  async function approve(id: string) {
    try {
      await apiRequest(`developer/deployments/${id}/approve`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed.');
    }
  }

  async function deployConfirmed() {
    if (!confirmDeploy) return;
    try {
      await apiRequest(`developer/deployments/${confirmDeploy.id}/deploy`, { method: 'POST' });
      setConfirmDeploy(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deployment failed.');
      setConfirmDeploy(null);
    }
  }

  async function rollback(id: string) {
    try {
      await apiRequest(`developer/deployments/${id}/rollback`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rollback failed.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="OPERATIONS / DEPLOYMENT & RELEASE CENTRE"
        title="Deployment & Release Centre"
        description="Production deployments enforce release approval, verified backup status, and a declared rollback target."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">QUEUE RELEASE</div><h2>Create release candidate</h2></div><Rocket size={18} className="section-title-icon" /></div>
          <form onSubmit={createRelease} className="stack-form">
            <div className="form-two-col">
              <Field label="Release version"><input className="mono" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} required /></Field>
              <Field label="Target environment">
                <select value={form.environment} onChange={(e) => setForm({ ...form, environment: e.target.value as 'STAGING' | 'PRODUCTION' })}>
                  <option value="STAGING">STAGING</option>
                  <option value="PRODUCTION">PRODUCTION</option>
                </select>
              </Field>
            </div>
            <div className="form-two-col">
              <Field label="Git branch"><input className="mono" value={form.gitBranch} onChange={(e) => setForm({ ...form, gitBranch: e.target.value })} /></Field>
              <Field label="Rollback target"><input className="mono" value={form.rollbackVersion} onChange={(e) => setForm({ ...form, rollbackVersion: e.target.value })} /></Field>
            </div>
            <Field label="Release notes"><textarea rows={2} value={form.releaseNotes} onChange={(e) => setForm({ ...form, releaseNotes: e.target.value })} /></Field>
            <label className="scope-option"><input type="checkbox" checked={form.backupVerified} onChange={(e) => setForm({ ...form, backupVerified: e.target.checked })} /><span>Pre-deployment backup verified</span></label>
            <button className="primary-button" type="submit"><Plus size={15} />Queue release</button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">RELEASE PIPELINE</div><h2>Deployments &amp; rollbacks</h2></div></div>
          {loading && !releases.length ? <LoadingCard label="Loading releases" /> : releases.length === 0 ? <div className="inline-empty">No releases queued yet.</div> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Version</th><th>Env</th><th>Approval</th><th>Backup</th><th>Status</th><th>Controls</th></tr></thead>
                <tbody>
                  {releases.map((r) => (
                    <tr key={r.id}>
                      <td><strong className="mono">{r.version}</strong><span className="table-subline mono">{r.gitBranch} · rollback→{r.rollbackVersion || 'none'}</span></td>
                      <td>{r.environment}</td>
                      <td><StatusBadge status={r.approvalStatus} /></td>
                      <td>{r.backupVerified ? <CheckCircle2 size={14} color="#34d399" /> : 'No'}</td>
                      <td><StatusBadge status={r.status} /></td>
                      <td>
                        <div className="table-actions">
                          {r.approvalStatus === 'PENDING' ? <button className="text-action" onClick={() => void approve(r.id)}>Approve</button> : null}
                          {r.status === 'QUEUED' ? <button className="text-action" onClick={() => setConfirmDeploy(r)}>Deploy</button> : null}
                          {r.status === 'LIVE' ? <button className="text-action" onClick={() => void rollback(r.id)}><RotateCcw size={12} /> Rollback</button> : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <ConfirmModal
        open={Boolean(confirmDeploy)}
        title={`Deploy ${confirmDeploy?.version ?? ''} to ${confirmDeploy?.environment ?? ''}`}
        description="Confirm release promotion. Production deployments verify approval status, backup check, and rollback target."
        confirmLabel="Promote release"
        onCancel={() => setConfirmDeploy(null)}
        onConfirm={() => void deployConfirmed()}
      />
    </div>
  );
}
