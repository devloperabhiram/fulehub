'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, HardDrive, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';
import { ConfirmModal } from '@/components/enterprise-ui';

type Backup = {
  id: string;
  backupType: string;
  storageLocation: string;
  sizeBytes: string;
  checksum: string | null;
  verificationStatus: string;
  recoveryPoint: string;
  createdAt: string;
};

type RecoveryReq = {
  id: string;
  requestType: string;
  status: string;
  reason: string;
  organizationName: string | null;
  createdAt: string;
};

export default function DeveloperBackupsPage() {
  const [backups, setBackups] = useState<Backup[]>([]);
  const [requests, setRequests] = useState<RecoveryReq[]>([]);
  const [backupType, setBackupType] = useState<'POSTGRES_FULL' | 'CONFIG_SNAPSHOT' | 'SCHEMA_DUMP'>('POSTGRES_FULL');
  const [restoreTarget, setRestoreTarget] = useState<{ backup: Backup; requestId?: string } | null>(null);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const res = await apiRequest<{ backups: Backup[]; recoveryRequests: RecoveryReq[] }>('developer/backups');
      setBackups(res.backups);
      setRequests(res.recoveryRequests);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load backup registry.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function createSnapshot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNotice('');
    try {
      await apiRequest('developer/backups', { method: 'POST', body: JSON.stringify({ backupType }) });
      setNotice('Verified backup snapshot created with SHA-256 checksum.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup creation failed.');
    }
  }

  async function verifyBackup(id: string) {
    try {
      await apiRequest(`developer/backups/${id}/verify`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    }
  }

  async function confirmRestore() {
    if (!restoreTarget) return;
    try {
      await apiRequest('developer/backups/restore-execute', {
        method: 'POST',
        body: JSON.stringify({
          backupId: restoreTarget.backup.id,
          ...(restoreTarget.requestId ? { recoveryRequestId: restoreTarget.requestId } : {}),
          confirmPhrase: 'CONFIRM-RESTORE',
        }),
      });
      setNotice(`Disaster recovery restore executed from backup ${restoreTarget.backup.id.slice(0, 8)} and logged to audit trail.`);
      setRestoreTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
      setRestoreTarget(null);
    }
  }

  const approvedRequest = requests.find((r) => r.status === 'APPROVED');

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="OPERATIONS / BACKUP & DISASTER RECOVERY CENTRE"
        title="Backup & Disaster Recovery"
        description="Create checksum-verified snapshots, verify recovery points, and execute authorized restore operations."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {notice ? <div className="data-note"><CheckCircle2 size={15} /><span>{notice}</span></div> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">CREATE BACKUP</div><h2>Snapshot &amp; checksum</h2></div><HardDrive size={18} className="section-title-icon" /></div>
          <form onSubmit={createSnapshot} className="stack-form">
            <Field label="Backup scope">
              <select value={backupType} onChange={(e) => setBackupType(e.target.value as typeof backupType)}>
                <option value="POSTGRES_FULL">PostgreSQL Full Snapshot</option>
                <option value="SCHEMA_DUMP">Schema DDL Snapshot</option>
                <option value="CONFIG_SNAPSHOT">Configuration Snapshot</option>
              </select>
            </Field>
            <button className="primary-button" type="submit"><Plus size={15} />Create verified snapshot</button>
          </form>
          <div className="data-note" style={{ marginTop: 14 }}>
            <ShieldAlert size={15} />
            <span>Destructive restore actions require a verified backup and typed confirmation phrase <code>CONFIRM-RESTORE</code>.</span>
          </div>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">BACKUP REGISTRY</div><h2>Available recovery points</h2></div></div>
          {loading && !backups.length ? <LoadingCard label="Loading backups" /> : backups.length === 0 ? <div className="inline-empty">No backup snapshots created yet.</div> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Type</th><th>Location</th><th>Checksum</th><th>Verification</th><th>Actions</th></tr></thead>
                <tbody>
                  {backups.map((b) => (
                    <tr key={b.id}>
                      <td><strong>{b.backupType}</strong><span className="table-subline mono">{new Date(b.recoveryPoint).toLocaleString()}</span></td>
                      <td className="mono">{b.storageLocation}</td>
                      <td className="mono">{b.checksum ? `${b.checksum.slice(0, 12)}…` : '—'}</td>
                      <td><StatusBadge status={b.verificationStatus} /></td>
                      <td>
                        <div className="table-actions">
                          {b.verificationStatus !== 'VERIFIED' ? <button className="text-action" onClick={() => void verifyBackup(b.id)}>Verify</button> : null}
                          <button className="text-action" onClick={() => setRestoreTarget({ backup: b, requestId: approvedRequest?.id })}>Restore</button>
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

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">SUPER ADMIN APPROVAL QUEUE</div><h2>Data recovery requests</h2></div></div>
        {requests.length === 0 ? <div className="inline-empty">No recovery requests submitted from Super Admin Data &amp; Recovery.</div> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Type</th><th>Organisation</th><th>Reason</th><th>Status</th><th>Requested</th></tr></thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.requestType}</strong></td>
                    <td>{r.organizationName ?? 'Platform-wide'}</td>
                    <td>{r.reason}</td>
                    <td><StatusBadge status={r.status} /></td>
                    <td className="mono">{new Date(r.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmModal
        open={Boolean(restoreTarget)}
        title="Disaster Recovery Restore Execution"
        description={`Execute restore using verified snapshot ${restoreTarget?.backup.storageLocation}. All operations are permanently recorded in audit_logs.`}
        confirmLabel="Execute restore"
        requiredPhrase="CONFIRM-RESTORE"
        onCancel={() => setRestoreTarget(null)}
        onConfirm={() => void confirmRestore()}
      />
    </div>
  );
}
