'use client';

import { useEffect, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatCard } from '@/components/ui';
import { BarChartSvg, ExportCsvButton } from '@/components/enterprise-ui';

type RevenuePayload = {
  totals: { grossRevenue: string; taxTotal: string; refundTotal: string; outstandingReceivables: string };
  byPlan: Array<{ planName: string; subscriptionCount: number; revenue: string }>;
  byOrganization: Array<{ organizationName: string; revenue: string; transactions: number }>;
  monthlyTrend: Array<{ month: string; revenue: string; count: number }>;
};

export default function SuperAdminRevenuePage() {
  const [data, setData] = useState<RevenuePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<RevenuePayload>('super-admin/revenue'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load revenue analytics.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const net = data ? Number(data.totals.grossRevenue) - Number(data.totals.refundTotal) : 0;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / REVENUE & FINANCE"
        title="Platform Revenue & Financial Ledger"
        description="Analyse gross revenue, net collections, GST tax totals, plan-wise breakdown, and organisation revenue."
        action={
          <div className="heading-actions">
            <ExportCsvButton filename="fuelverse-revenue-by-org.csv" rows={data?.byOrganization ?? []} />
            <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>
          </div>
        }
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Computing financial totals" /> : null}
      {data ? (
        <>
          <div className="stats-grid">
            <StatCard label="Gross Revenue" value={`₹${Number(data.totals.grossRevenue).toLocaleString('en-IN')}`} detail="Successful collections" icon={<BarChart3 size={19} />} tone="mint" />
            <StatCard label="Net Revenue" value={`₹${net.toLocaleString('en-IN')}`} detail="After refunds" icon={<BarChart3 size={19} />} tone="blue" />
            <StatCard label="GST / Tax Summary" value={`₹${Number(data.totals.taxTotal).toLocaleString('en-IN')}`} detail="Recorded invoice tax" icon={<BarChart3 size={19} />} tone="violet" />
            <StatCard label="Outstanding Receivables" value={`₹${Number(data.totals.outstandingReceivables).toLocaleString('en-IN')}`} detail="Unpaid pending invoices" icon={<BarChart3 size={19} />} tone="amber" />
          </div>

          <div className="content-grid two-columns">
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">MONTHLY TREND</div><h2>Collections by month</h2></div></div>
              <BarChartSvg items={data.monthlyTrend.map((m) => ({ label: m.month, value: Number(m.revenue) }))} color="#43b99a" />
            </section>

            <section className="glass-card content-card table-panel">
              <div className="section-title-row"><div><div className="eyebrow">PLAN-WISE REVENUE</div><h2>Active subscription tiers</h2></div></div>
              {data.byPlan.length === 0 ? <div className="inline-empty">No subscription plans defined yet.</div> : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Plan</th><th>Active Tenants</th><th>Recurring Revenue</th></tr></thead>
                    <tbody>
                      {data.byPlan.map((p) => (
                        <tr key={p.planName}><td><strong>{p.planName}</strong></td><td>{p.subscriptionCount}</td><td>₹{p.revenue}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">ORGANISATION CONTRIBUTION</div><h2>Revenue by business</h2></div></div>
            {data.byOrganization.length === 0 ? <div className="inline-empty">No organisations yet.</div> : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Organisation</th><th>Paid Transactions</th><th>Collected Revenue</th></tr></thead>
                  <tbody>
                    {data.byOrganization.map((o) => (
                      <tr key={o.organizationName}><td><strong>{o.organizationName}</strong></td><td>{o.transactions}</td><td>₹{o.revenue}</td></tr>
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
