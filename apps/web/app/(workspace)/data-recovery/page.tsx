'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { HardDrive, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type RecoveryPayload = {
  requests: Array<{ id: string; organizationName: string | null; requestType: string; status: string; reason: string; targetPoint: string | null; createdAt: string }>;
  backups: Array<{ id: string; backupType: string; verificationStatus: string; recoveryPoint: string }>;
};

type OrgOption = { id: string; name: string };

export default function SuperAdminDataRecoveryPage() {
  const [data, setData] = useState<RecoveryPayload | null>(null);
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [form, setForm] = useState({ organizationId: '', requestType: 'RESTORE' as 'BACKUP' | 'RESTORE' | 'EXPORT', reason: '', targetPoint: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [rec, o] = await Promise.all([
        apiRequest<RecoveryPayload>('super-admin/data-recovery'),
        apiRequest<OrgOption[]>('organizations'),
      ]);
      setData(rec);
      setOrgs(o);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Data & Recovery.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function submitRequest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('super-admin/data-recovery', {
        method: 'POST',
        body: JSON.stringify({ ...form, organizationId: form.organizationId || undefined, targetPoint: form.targetPoint || undefined }),
      });
      setForm({ organizationId: '', requestType: 'RESTORE', reason: '', targetPoint: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create recovery request.');
    }
  }

  async function review(id: string, status: 'APPROVED' | 'REJECTED') {
    try {
      await apiRequest(`super-admin/data-recovery/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval update failed.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / DATA & RECOVERY"
        title="Data Governance & Restore Approvals"
        description="Submit and approve backup, export, and restore requests. Actual database execution is performed strictly through the Developer Recovery workflow."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">NEW GOVERNANCE REQUEST</div><h2>Request data action</h2></div><HardDrive size={18} className="section-title-icon" /></div>
          <form onSubmit={submitRequest} className="stack-form">
            <Field label="Request type">
              <select value={form.requestType} onChange={(e) => setForm({ ...form, requestType: e.target.value as 'BACKUP' | 'RESTORE' | 'EXPORT' })}>
                <option value="RESTORE">Restore Request</option>
                <option value="BACKUP">Backup Snapshot</option>
                <option value="EXPORT">Tenant Data Export</option>
              </select>
            </Field>
            <Field label="Organisation (optional)">
              <select value={form.organizationId} onChange={(e) => setForm({ ...form, organizationId: e.target.value })}>
                <option value="">Platform-wide</option>
                {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
            <Field label="Target recovery point (optional)"><input value={form.targetPoint} onChange={(e) => setForm({ ...form, targetPoint: e.target.value })} placeholder="Latest verified snapshot" /></Field>
            <Field label="Justification"><textarea rows={3} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} required /></Field>
            <button className="primary-button" type="submit"><Plus size={15} />Submit governance request</button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">APPROVAL WORKFLOW</div><h2>Recovery &amp; export queue</h2></div><ShieldCheck size={18} className="section-title-icon" /></div>
          {loading && !data ? <LoadingCard label="Loading recovery requests" /> : !data?.requests.length ? <div className="inline-empty">No recovery requests submitted yet.</div> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Type</th><th>Organisation</th><th>Reason</th><th>Status</th><th>Decision</th></tr></thead>
                <tbody>
                  {data.requests.map((r) => (
                    <tr key={r.id}>
                      <td><strong>{r.requestType}</strong><span className="table-subline">{r.targetPoint || 'Latest'}</span></td>
                      <td>{r.organizationName ?? 'Platform'}</td>
                      <td>{r.reason}</td>
                      <td><StatusBadge status={r.status.toLowerCase()} /></td>
                      <td>
                        <div className="table-actions">
                          {r.status === 'PENDING_APPROVAL' ? (
                            <>
                              <button className="text-action" onClick={() => void review(r.id, 'APPROVED')}>Approve</button>
                              <button className="text-action" onClick={() => void review(r.id, 'REJECTED')}>Reject</button>
                            </>
                          ) : <span className="muted-copy">{r.status}</span>}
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
    </div>
  );
}
