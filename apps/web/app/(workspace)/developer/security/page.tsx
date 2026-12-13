'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type SecurityPayload = {
  configChecks: Array<{ check: string; status: string; detail: string }>;
  failedUsers: Array<{ id: string; email: string; fullName: string; failedLoginCount: number; lastLoginAt: string | null }>;
  activeSessions: Array<{ id: string; email: string; fullName: string; ipAddress: string | null; deviceLabel: string | null; lastActiveAt: string }>;
  recentAuthAudits: Array<{ id: string; action: string; createdAt: string; metadata: Record<string, unknown> }>;
};

export default function DeveloperSecurityPage() {
  const [data, setData] = useState<SecurityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<SecurityPayload>('developer/security'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load security overview.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="OPERATIONS / SECURITY & VULNERABILITIES"
        title="Technical Security Audit"
        description="Runtime security configuration checks, failed authentication spikes, active sessions, and security audit trail."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Running security configuration audit" /> : null}
      {data ? (
        <>
          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">CONFIGURATION AUDIT</div><h2>Platform security controls</h2></div><ShieldCheck size={18} className="section-title-icon" /></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Control</th><th>Status</th><th>Detail</th></tr></thead>
                <tbody>
                  {data.configChecks.map((c) => (
                    <tr key={c.check}>
                      <td><strong>{c.check}</strong></td>
                      <td><StatusBadge status={c.status} /></td>
                      <td>{c.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="content-grid two-columns">
            <section className="glass-card content-card table-panel">
              <div className="section-title-row"><div><div className="eyebrow">FAILED LOGIN MONITORING</div><h2>Accounts with failed attempts</h2></div><ShieldAlert size={18} className="section-title-icon" /></div>
              {data.failedUsers.length === 0 ? <div className="inline-empty">No elevated failed login counts detected.</div> : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Account</th><th>Failed attempts</th><th>Last login</th></tr></thead>
                    <tbody>
                      {data.failedUsers.map((u) => (
                        <tr key={u.id}>
                          <td><strong>{u.fullName}</strong><span className="table-subline">{u.email}</span></td>
                          <td className="mono">{u.failedLoginCount}</td>
                          <td className="mono">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="glass-card content-card table-panel">
              <div className="section-title-row"><div><div className="eyebrow">SECURITY EVENT LOGS</div><h2>Recent auth &amp; identity events</h2></div></div>
              {data.recentAuthAudits.length === 0 ? <div className="inline-empty">No recent auth events.</div> : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Event</th><th>Timestamp</th></tr></thead>
                    <tbody>
                      {data.recentAuthAudits.map((a) => (
                        <tr key={a.id}>
                          <td><StatusBadge status={a.action} /></td>
                          <td className="mono">{new Date(a.createdAt).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
