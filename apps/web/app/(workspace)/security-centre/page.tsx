'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type SecurityCentre = {
  failedLogins: Array<{ id: string; email: string; fullName: string; platformRole: string | null; failedLoginCount: number; lastLoginAt: string | null }>;
  activeSessions: Array<{ id: string; email: string; fullName: string; platformRole: string | null; ipAddress: string | null; deviceLabel: string | null; lastActiveAt: string }>;
  policy: Record<string, unknown>;
  recentSecurityEvents: Array<{ id: string; action: string; entityType: string; createdAt: string }>;
};

export default function SuperAdminSecurityCentrePage() {
  const [data, setData] = useState<SecurityCentre | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<SecurityCentre>('super-admin/security-centre'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Security Centre.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function revoke(id: string) {
    try {
      await apiRequest(`super-admin/security-centre/sessions/${id}/revoke`, { method: 'PATCH' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke session.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / SECURITY CENTRE"
        title="Platform Access & Session Security"
        description="Monitor failed login attempts, enforce password & MFA policies, revoke active sessions, and review security events."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Loading security telemetry" /> : null}

      {data ? (
        <>
          <div className="content-grid two-columns">
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">SECURITY POLICY</div><h2>Active enforcement rules</h2></div><ShieldCheck size={18} className="section-title-icon" /></div>
              <div className="snapshot-list">
                <div><span>Minimum password length</span><strong>{String(data.policy.passwordMinLength ?? 12)} chars</strong></div>
                <div><span>Session expiry</span><strong>{String(data.policy.sessionExpiryHours ?? 8)} hours</strong></div>
                <div><span>Max failed login attempts</span><strong>{String(data.policy.maxFailedLoginAttempts ?? 5)}</strong></div>
                <div><span>Admin MFA policy</span><StatusBadge status={data.policy.enforceMfaForAdmins ? 'active' : 'not_configured'} /></div>
                <div><span>IP allowlisting</span><StatusBadge status={data.policy.ipAllowlistEnabled ? 'active' : 'not_configured'} /></div>
              </div>
            </section>

            <section className="glass-card content-card table-panel">
              <div className="section-title-row"><div><div className="eyebrow">FAILED LOGIN MONITOR</div><h2>Accounts with failed attempts</h2></div><ShieldAlert size={18} className="section-title-icon" /></div>
              {data.failedLogins.length === 0 ? <div className="inline-empty">No elevated failed login attempts recorded.</div> : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Account</th><th>Role</th><th>Attempts</th></tr></thead>
                    <tbody>
                      {data.failedLogins.map((u) => (
                        <tr key={u.id}><td><strong>{u.fullName}</strong><span className="table-subline">{u.email}</span></td><td>{u.platformRole ?? 'BUSINESS'}</td><td>{u.failedLoginCount}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">ACTIVE SESSIONS</div><h2>Session revocation control</h2></div></div>
            {data.activeSessions.length === 0 ? <div className="inline-empty">No tracked active sessions yet.</div> : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>User</th><th>Device / IP</th><th>Last Active</th><th>Control</th></tr></thead>
                  <tbody>
                    {data.activeSessions.map((s) => (
                      <tr key={s.id}>
                        <td><strong>{s.fullName}</strong><span className="table-subline">{s.email}</span></td>
                        <td>{s.deviceLabel || 'Web Session'} · {s.ipAddress || '—'}</td>
                        <td>{new Date(s.lastActiveAt).toLocaleString()}</td>
                        <td><button className="text-action" onClick={() => void revoke(s.id)}>Revoke</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
