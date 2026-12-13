'use client';

import { useEffect, useState } from 'react';
import { History, Layers3, LifeBuoy, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';

type AdminOpsPayload = {
  permissions: string[];
  scopedOrganizationCount: number;
  tickets: Array<{ id: string; ticketCode: string; subject: string; priority: string; status: string; createdAt: string }>;
  onboarding: Array<{ id: string; organizationName: string; ownerEmail: string; status: string; createdAt: string }>;
  subscriptions: Array<{ id: string; organizationName: string; planName: string; status: string; amount: number; periodEnd: string }>;
  activities: Array<{ id: string; action: string; entityType: string; createdAt: string }>;
};

export default function AdminOperationsPage() {
  const [data, setData] = useState<AdminOpsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<AdminOpsPayload>('admins/my-operations'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load scoped admin operations.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="ADMIN PANEL / SCOPED OPERATIONS"
        title="Scoped Support, Onboarding & Activity"
        description="View tickets, onboarding requests, subscriptions, and your personal audit trail strictly within your Super Admin-assigned scopes."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Loading scoped admin operations" /> : null}

      {data ? (
        <>
          <div className="stats-grid three-stat-grid">
            <StatCard label="Scoped organisations" value={data.scopedOrganizationCount} detail="Assigned by Super Admin" icon={<Layers3 size={19} />} tone="mint" />
            <StatCard label="Permitted tickets" value={data.tickets.length} detail="Within org scope" icon={<LifeBuoy size={19} />} tone="blue" />
            <StatCard label="My audit events" value={data.activities.length} detail="Personal activity trail" icon={<History size={19} />} tone="violet" />
          </div>

          <div className="dev-two-col">
            <section className="glass-card content-card table-panel">
              <div className="section-title-row"><div><div className="eyebrow">SUPPORT TICKETS</div><h2>Scoped support queue</h2></div></div>
              {data.tickets.length === 0 ? <div className="inline-empty">No scoped support tickets or permission not granted.</div> : (
                <div className="table-wrap"><table className="data-table"><thead><tr><th>Ticket</th><th>Priority</th><th>Status</th></tr></thead><tbody>{data.tickets.map((t) => <tr key={t.id}><td><strong>{t.subject}</strong><span className="table-subline mono">{t.ticketCode}</span></td><td><StatusBadge status={t.priority} /></td><td><StatusBadge status={t.status} /></td></tr>)}</tbody></table></div>
              )}
            </section>

            <section className="glass-card content-card table-panel">
              <div className="section-title-row"><div><div className="eyebrow">MY ACTIVITY</div><h2>Personal audit history</h2></div><ShieldCheck size={18} /></div>
              {data.activities.length === 0 ? <div className="inline-empty">No recent actions recorded for your account.</div> : (
                <div className="table-wrap"><table className="data-table"><thead><tr><th>Action</th><th>Entity</th><th>Time</th></tr></thead><tbody>{data.activities.map((a) => <tr key={a.id}><td><StatusBadge status={a.action} /></td><td>{a.entityType}</td><td className="mono">{new Date(a.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div>
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
