'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { RefreshCw, ShieldCheck, UserPlus } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';
import { InvitationNotice, type InvitationDelivery } from '@/components/invitation-notice';

type DevMember = {
  id: string;
  email: string;
  fullName: string;
  developerRole: string;
  permissions: string[];
  isActive: boolean;
  lastLoginAt: string | null;
};

const devPerms = ['monitoring.read', 'engines.manage', 'databases.read', 'deployments.approve', 'backups.execute', 'security.audit'];

export default function DeveloperTeamPage() {
  const [members, setMembers] = useState<DevMember[]>([]);
  const [form, setForm] = useState({ fullName: '', email: '', developerRole: 'Backend Engineer', permissions: ['monitoring.read', 'databases.read'] });
  const [createdInvite, setCreatedInvite] = useState<InvitationDelivery | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setMembers(await apiRequest<DevMember[]>('developer/team'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load developer team.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function createMember(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreatedInvite(null);
    try {
      const res = await apiRequest<{ member: { email: string }; invitation: InvitationDelivery }>('developer/team', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setCreatedInvite({ ...res.invitation, email: res.member.email });
      setForm({ fullName: '', email: '', developerRole: 'Backend Engineer', permissions: ['monitoring.read', 'databases.read'] });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create developer account.');
    }
  }

  async function toggleActive(m: DevMember) {
    try {
      await apiRequest(`developer/team/${m.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !m.isActive }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update developer status.');
    }
  }

  function togglePerm(p: string) {
    setForm((cur) => ({
      ...cur,
      permissions: cur.permissions.includes(p) ? cur.permissions.filter((x) => x !== p) : [...cur.permissions, p],
    }));
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="ADMINISTRATION / DEVELOPER TEAM & ACCESS"
        title="Developer Team & Permissions"
        description="Manage engineering team accounts, sub-roles, and module-level technical permissions."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {createdInvite ? (
        <InvitationNotice eyebrow="DEVELOPER ACCOUNT INVITED" invitation={createdInvite} />
      ) : null}

      <div className="content-grid admin-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">PROVISION ENGINEER</div><h2>Add developer member</h2></div><UserPlus size={18} className="section-title-icon" /></div>
          <form onSubmit={createMember} className="stack-form">
            <Field label="Full name"><input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required /></Field>
            <Field label="Email"><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></Field>
            <Field label="Engineering role">
              <select value={form.developerRole} onChange={(e) => setForm({ ...form, developerRole: e.target.value })}>
                <option>Lead Architect</option>
                <option>Backend Engineer</option>
                <option>DevOps / SRE</option>
                <option>Security Engineer</option>
                <option>QA Read-Only</option>
              </select>
            </Field>
            <div className="form-field">
              <span>Module permissions</span>
              <div className="permission-picker">
                {devPerms.map((p) => (
                  <label key={p} className="scope-option">
                    <input type="checkbox" checked={form.permissions.includes(p)} onChange={() => togglePerm(p)} />
                    <span className="mono">{p}</span>
                  </label>
                ))}
              </div>
            </div>
            <button className="primary-button" type="submit"><UserPlus size={15} />Create developer</button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">ENGINEERING DIRECTORY</div><h2>Developer accounts</h2></div><ShieldCheck size={18} className="section-title-icon" /></div>
          {loading ? <LoadingCard label="Loading developer accounts" /> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Engineer</th><th>Role</th><th>Permissions</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td><strong>{m.fullName}</strong><span className="table-subline">{m.email}</span></td>
                      <td>{m.developerRole}</td>
                      <td className="mono">{(m.permissions ?? []).length} grants</td>
                      <td><StatusBadge status={m.isActive ? 'active' : 'suspended'} /></td>
                      <td><button className="text-action" onClick={() => void toggleActive(m)}>{m.isActive ? 'Deactivate' : 'Activate'}</button></td>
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
