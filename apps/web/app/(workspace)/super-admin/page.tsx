'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Building2,
  CircleDollarSign,
  CreditCard,
  Fuel,
  LifeBuoy,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';
import { BarChartSvg } from '@/components/enterprise-ui';

type SuperAdminOverview = {
  generatedAt: string;
  kpis: {
    totalOrganizations: number;
    activeOrganizations: number;
    suspendedOrganizations: number;
    pendingOrganizations: number;
    totalStations: number;
    activeStations: number;
    inactiveStations: number;
    totalUsers: number;
    totalAdmins: number;
    activeSubscriptions: number;
    expiredSubscriptions: number;
    trialAccounts: number;
    pendingPaymentsAmount: string;
    pendingPaymentsCount: number;
    openTickets: number;
    pendingOnboarding: number;
    pendingRefunds: number;
  };
  revenue: { mrr: string; arr: string; todayRevenue: string; totalCollected: string };
  pendingActions: Array<{ kind: string; count: number }>;
  recentActivity: Array<{ id: string; action: string; entityType: string; actorName: string | null; actorEmail: string | null; createdAt: string }>;
  organizationsByState: Array<{ state: string; count: number }>;
  moduleUsage: Array<{ key: string; name: string; globallyEnabled: boolean; enabledOrganizations: number }>;
};

export default function SuperAdminDashboardPage() {
  const [data, setData] = useState<SuperAdminOverview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<SuperAdminOverview>('super-admin/overview'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform overview.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const k = data?.kpis;
  const rev = data?.revenue;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="PLATFORM CONTROL / SUPER ADMIN DASHBOARD"
        title="Enterprise SaaS Control Centre"
        description="Live PostgreSQL overview of fuel retail organisations, stations, subscriptions, revenue, and platform operations."
        action={
          <div className="heading-actions">
            <div className="date-chip"><Activity size={14} /> Live database metrics</div>
            <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>
          </div>
        }
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Loading live platform telemetry" /> : null}

      {data && k && rev ? (
        <>
          <div className="stats-grid">
            <StatCard label="Total Organisations" value={k.totalOrganizations} detail={`${k.activeOrganizations} active · ${k.suspendedOrganizations} suspended`} icon={<Building2 size={19} />} tone="mint" />
            <StatCard label="Fuel Stations" value={k.totalStations} detail={`${k.activeStations} operational · ${k.inactiveStations} inactive`} icon={<Fuel size={19} />} tone="blue" />
            <StatCard label="Active Subscriptions" value={k.activeSubscriptions} detail={`${k.trialAccounts} trials · ${k.expiredSubscriptions} expired`} icon={<CreditCard size={19} />} tone="violet" />
            <StatCard label="Monthly Recurring (MRR)" value={`₹${Number(rev.mrr).toLocaleString('en-IN')}`} detail={`ARR ₹${Number(rev.arr).toLocaleString('en-IN')} · Today ₹${Number(rev.todayRevenue).toLocaleString('en-IN')}`} icon={<CircleDollarSign size={19} />} tone="amber" />
          </div>

          <div className="stats-grid">
            <StatCard label="Platform Users" value={k.totalUsers} detail={`${k.totalAdmins} platform Admins`} icon={<Users size={19} />} tone="blue" />
            <StatCard label="Pending Payments" value={k.pendingPaymentsCount} detail={`₹${Number(k.pendingPaymentsAmount).toLocaleString('en-IN')} outstanding`} icon={<CircleDollarSign size={19} />} tone="amber" />
            <StatCard label="Open Support Tickets" value={k.openTickets} detail="Awaiting resolution" icon={<LifeBuoy size={19} />} tone="violet" />
            <StatCard label="Pending Onboarding" value={k.pendingOnboarding} detail={`${k.pendingRefunds} pending refunds`} icon={<UserCheck size={19} />} tone="mint" />
          </div>

          <div className="content-grid two-columns">
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">QUICK ACTIONS</div><h2>Operate your platform</h2><p>Direct workflows across tenant, billing, and governance modules.</p></div><Zap size={18} className="section-title-icon" /></div>
              <div className="action-list">
                <Link href="/organizations" className="action-row"><div className="action-icon mint"><Building2 size={18} /></div><div><strong>Create Organisation</strong><span>Provision business, owner account, and initial station</span></div><ArrowUpRight size={16} /></Link>
                <Link href="/administrators" className="action-row"><div className="action-icon blue"><Users size={18} /></div><div><strong>Create Admin</strong><span>Assign granular permissions and organisation scopes</span></div><ArrowUpRight size={16} /></Link>
                <Link href="/subscriptions" className="action-row"><div className="action-icon mint"><CreditCard size={18} /></div><div><strong>Subscription Plans</strong><span>Configure pricing tiers, trials, and tenant plans</span></div><ArrowUpRight size={16} /></Link>
                <Link href="/onboarding" className="action-row"><div className="action-icon blue"><UserCheck size={18} /></div><div><strong>Onboarding Centre</strong><span>Review business verifications and KYC approvals</span></div><ArrowUpRight size={16} /></Link>
              </div>
            </section>

            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">GEOGRAPHIC DISTRIBUTION</div><h2>Organisations by state</h2><p>Aggregated directly from PostgreSQL organisation records.</p></div><Building2 size={18} className="section-title-icon" /></div>
              <BarChartSvg
                items={data.organizationsByState.map((s) => ({ label: s.state.slice(0, 10), value: s.count }))}
                color="#43b99a"
              />
            </section>
          </div>

          <div className="content-grid two-columns">
            <section className="glass-card content-card table-panel">
              <div className="section-title-row"><div><div className="eyebrow">PENDING ACTION CENTRE</div><h2>Items requiring review</h2></div><ShieldCheck size={18} className="section-title-icon" /></div>
              <div className="snapshot-list">
                {data.pendingActions.map((p) => (
                  <div key={p.kind}>
                    <span>{p.kind.replaceAll('_', ' ')}</span>
                    <strong>{p.count}</strong>
                  </div>
                ))}
              </div>
            </section>

            <section className="glass-card content-card table-panel">
              <div className="section-title-row"><div><div className="eyebrow">RECENT PLATFORM ACTIVITY</div><h2>Latest platform events</h2></div></div>
              {data.recentActivity.length === 0 ? <div className="inline-empty">No recent audit events.</div> : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Action</th><th>Actor</th><th>Time</th></tr></thead>
                    <tbody>
                      {data.recentActivity.map((a) => (
                        <tr key={a.id}>
                          <td><StatusBadge status={a.action} /></td>
                          <td>{a.actorName ?? 'System'}</td>
                          <td>{new Date(a.createdAt).toLocaleString()}</td>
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
