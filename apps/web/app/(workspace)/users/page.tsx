'use client';

import { useEffect, useState } from 'react';
import { KeyRound, RefreshCw, Users } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';
import { ExportCsvButton } from '@/components/enterprise-ui';
import { InvitationNotice, type InvitationDelivery } from '@/components/invitation-notice';

type PlatformUser = {
  id: string;
  email: string;
  fullName: string;
  platformRole: string | null;
  adminCategory: string | null;
  isActive: boolean;
  emailVerified: boolean;
  firebaseLinked: boolean;
  lastLoginAt: string | null;
  memberships: Array<{ organizationId: string; organizationName: string; role: string }>;
};

export default function SuperAdminUsersPage() {
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [role, setRole] = useState('');
  const [search, setSearch] = useState('');
  const [resetCred, setResetCred] = useState<InvitationDelivery | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (role) qs.set('role', role);
      if (search.trim()) qs.set('search', search.trim());
      setUsers(await apiRequest<PlatformUser[]>(`super-admin/users?${qs.toString()}`));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform users.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [role]);

  async function toggleUser(u: PlatformUser) {
    try {
      await apiRequest(`super-admin/users/${u.id}/status`, { method: 'PATCH', body: JSON.stringify({ isActive: !u.isActive }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user status.');
    }
  }

  async function resetPass(u: PlatformUser) {
    if (!window.confirm(`Send a password setup email to ${u.email}? Active sessions will be revoked.`)) return;
    try {
      setResetCred(await apiRequest<InvitationDelivery>(`super-admin/users/${u.id}/reset-password`, { method: 'POST' }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send password setup email.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / USER MANAGEMENT"
        title="Centralised User Directory"
        description="Search platform users, inspect email verification and organisation memberships, suspend accounts, or reset credentials."
        action={
          <div className="heading-actions">
            <input className="compact-search-input" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void load()} placeholder="Search name or email…" />
            <select className="compact-search-input" style={{ minWidth: 145 }} value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">All roles</option>
              <option value="ADMIN">Platform Admins</option>
              <option value="OWNER">Organisation Owners</option>
              <option value="MANAGER">Station Managers</option>
              <option value="ACCOUNTANT">Accountants</option>
              <option value="SUPERVISOR">Supervisors</option>
              <option value="ATTENDANT">Fuel Attendants</option>
              <option value="FLEET_CUSTOMER">Fleet Customers</option>
              <option value="CUSTOMER">Customers</option>
            </select>
            <ExportCsvButton filename="fuelverse-users.csv" rows={users} />
            <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>
          </div>
        }
      />
      {error ? <ErrorCard message={error} /> : null}
      {resetCred ? (
        <InvitationNotice eyebrow="PASSWORD SETUP LINK ISSUED" invitation={resetCred} />
      ) : null}

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">ACCOUNT DIRECTORY</div><h2>{users.length} accounts</h2></div><Users size={18} className="section-title-icon" /></div>
        {loading ? <LoadingCard label="Loading users" /> : users.length === 0 ? <div className="inline-empty">No matching user accounts.</div> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>User</th><th>Role / Scope</th><th>Email verified</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td><strong>{u.fullName}</strong><span className="table-subline">{u.email}</span></td>
                    <td>{u.platformRole ?? (u.memberships.map((m) => `${m.role} (${m.organizationName})`).join(', ') || 'Unassigned')}</td>
                    <td><StatusBadge status={u.emailVerified ? 'healthy' : 'not_configured'} /></td>
                    <td><StatusBadge status={u.isActive ? 'active' : 'suspended'} /></td>
                    <td>
                      <div className="table-actions">
                        {u.platformRole !== 'DEVELOPER' && u.platformRole !== 'SUPER_ADMIN' ? (
                          <>
                            <button className="text-action" onClick={() => void toggleUser(u)}>{u.isActive ? 'Suspend' : 'Activate'}</button>
                            <button className="danger-icon" title="Reset password" onClick={() => void resetPass(u)}><KeyRound size={14} /></button>
                          </>
                        ) : <span className="muted-copy">Protected</span>}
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
  );
}
