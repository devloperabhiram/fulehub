'use client';

import { useEffect, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatCard } from '@/components/ui';
import { BarChartSvg, ExportCsvButton } from '@/components/enterprise-ui';

type AnalyticsPayload = {
  organizationGrowth: Array<{ month: string; newOrganizations: number }>;
  subscriptionBreakdown: { active: number; trial: number; expired: number; cancelled: number };
  geographicDistribution: Array<{ state: string; organizations: number; stations: number }>;
  moduleAdoption: Array<{ name: string; category: string; activeTenants: number }>;
};

export default function SuperAdminAnalyticsPage() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<AnalyticsPayload>('super-admin/analytics'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform analytics.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / PLATFORM ANALYTICS"
        title="Growth, Adoption & Retention"
        description="Measure tenant growth, geographic footprint, subscription retention, and module adoption across FUELVERSE."
        action={
          <div className="heading-actions">
            <ExportCsvButton filename="fuelverse-geo-analytics.csv" rows={data?.geographicDistribution ?? []} />
            <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>
          </div>
        }
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Aggregating platform analytics" /> : null}

      {data ? (
        <>
          <div className="stats-grid">
            <StatCard label="Active Subscriptions" value={data.subscriptionBreakdown.active} detail="Paying tenants" icon={<Activity size={19} />} tone="mint" />
            <StatCard label="Trial Subscriptions" value={data.subscriptionBreakdown.trial} detail="Conversion pipeline" icon={<Activity size={19} />} tone="blue" />
            <StatCard label="Expired Plans" value={data.subscriptionBreakdown.expired} detail="Renewal follow-up" icon={<Activity size={19} />} tone="amber" />
            <StatCard label="Cancelled Plans" value={data.subscriptionBreakdown.cancelled} detail="Churned accounts" icon={<Activity size={19} />} tone="violet" />
          </div>

          <div className="content-grid two-columns">
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">ORGANISATION GROWTH</div><h2>Monthly new businesses</h2></div></div>
              <BarChartSvg items={data.organizationGrowth.map((g) => ({ label: g.month, value: g.newOrganizations }))} color="#43b99a" />
            </section>
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">GEOGRAPHIC FOOTPRINT</div><h2>Organisations by state</h2></div></div>
              <BarChartSvg items={data.geographicDistribution.map((g) => ({ label: g.state.slice(0, 10), value: g.organizations }))} color="#5d9cda" />
            </section>
          </div>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">MODULE ADOPTION</div><h2>Active tenants per module</h2></div></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Module</th><th>Category</th><th>Enabled Organisations</th></tr></thead>
                <tbody>
                  {data.moduleAdoption.map((m) => (
                    <tr key={m.name}><td><strong>{m.name}</strong></td><td>{m.category}</td><td>{m.activeTenants}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
