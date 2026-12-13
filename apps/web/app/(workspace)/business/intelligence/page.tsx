'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { BarChart3, RefreshCw, Sliders, Sparkles } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { BarChartSvg } from '@/components/enterprise-ui';
import { ErrorCard, Field, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';

type IntelligencePayload = {
  generatedAt: string;
  predictiveFuelIntelligence: {
    dailySeries: Array<{ day: string; liters: number }>;
    forecast: Record<string, unknown>;
    tankVarianceAnalysis: Record<string, unknown>;
  };
  smartFinancialIntelligence: {
    unmatchedStatementsCount: number;
    unmatchedStatementsAmount: number;
    duplicateFlaggedCount: number;
  };
  workforceIntelligence: Array<{ status: string; count: number; overtime: number }>;
  fleetIntelligence: Array<{ companyName: string; creditLimit: number; outstandingBalance: number; status: string }>;
  customerExperienceIntelligence: Array<{ segment: string; count: number; points: number; spend: number }>;
  multiStationIntelligence: Array<{ id: string; name: string; code: string; litersSold: number; fuelRevenue: number; tankCount: number }>;
  procurementIntelligence: Array<{ name: string; orderCount: number; totalQuoted: number }>;
  maintenanceIntelligence: Array<{ recordType: string; count: number; totalCost: number }>;
  digitalBusinessTwin: { softwareOnlyNotice: string };
};

type SimulationResult = {
  mode: string;
  assumptions: string[];
  baseline: { revenue: number; expense: number; net: number };
  projected: { revenue: number; expense: number; net: number };
};

export default function BusinessIntelligencePage() {
  const [data, setData] = useState<IntelligencePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [simForm, setSimForm] = useState({ salesGrowthPct: 15, expenseChangePct: 5, additionalStations: 0, creditLimitChangePct: 10 });
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<IntelligencePayload>('business/intelligence'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load intelligence hub.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function runSimulation(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      setSimResult(await apiRequest<SimulationResult>('business/simulate', { method: 'POST', body: JSON.stringify(simForm) }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="15 ADVANCED BUSINESS INTELLIGENCE SYSTEMS · PYTHON + POSTGRESQL"
        title="Predictive Fuel, Financial, Multi-Station & What-If Simulator"
        description="Consolidated analytics across Predictive Fuel (Python Engine), Financial Matching, Workforce, Fleet, CRM, Multi-Station Twin, Procurement, Maintenance, and Business Simulation."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />

      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Running Business Intelligence & Python predictive models" /> : null}

      {data ? (
        <>
          <div className="stats-grid">
            <StatCard label="Unmatched Statements" value={data.smartFinancialIntelligence.unmatchedStatementsCount} detail={`₹${data.smartFinancialIntelligence.unmatchedStatementsAmount.toLocaleString('en-IN')}`} icon={<BarChart3 size={19} />} tone="amber" />
            <StatCard label="Duplicate Txns Flagged" value={data.smartFinancialIntelligence.duplicateFlaggedCount} detail="Smart Financial Intelligence" icon={<Sparkles size={19} />} tone="violet" />
            <StatCard label="Stations Benchmarked" value={data.multiStationIntelligence.length} detail="Multi-station twin" icon={<BarChart3 size={19} />} tone="mint" />
            <StatCard label="Fleet Accounts Tracked" value={data.fleetIntelligence.length} detail="Credit & transporter analytics" icon={<Sparkles size={19} />} tone="blue" />
          </div>

          <div className="dev-two-col">
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">PREDICTIVE FUEL INTELLIGENCE</div><h2>Demand forecast &amp; Python analytics</h2><p>{data.digitalBusinessTwin.softwareOnlyNotice}</p></div></div>
              {data.predictiveFuelIntelligence.dailySeries.length ? (
                <BarChartSvg
                  items={data.predictiveFuelIntelligence.dailySeries.map((d) => ({ label: d.day.slice(5), value: Math.round(d.liters) }))}
                  color="#3b9c87"
                />
              ) : null}
              <pre className="code-block" style={{ marginTop: 12 }}>{JSON.stringify(data.predictiveFuelIntelligence.forecast, null, 2)}</pre>
            </section>

            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">WHAT-IF SIMULATOR</div><h2>Business Simulation Engine</h2><p>Estimates are explicitly labelled and computed over your historical baseline.</p></div><Sliders size={18} /></div>
              <form onSubmit={runSimulation} className="stack-form">
                <div className="form-two-col">
                  <Field label="Sales growth (%)"><input type="number" value={simForm.salesGrowthPct} onChange={(e) => setSimForm({ ...simForm, salesGrowthPct: Number(e.target.value) })} /></Field>
                  <Field label="Expense change (%)"><input type="number" value={simForm.expenseChangePct} onChange={(e) => setSimForm({ ...simForm, expenseChangePct: Number(e.target.value) })} /></Field>
                </div>
                <div className="form-two-col">
                  <Field label="New stations added"><input type="number" min={0} value={simForm.additionalStations} onChange={(e) => setSimForm({ ...simForm, additionalStations: Number(e.target.value) })} /></Field>
                  <Field label="Credit limit change (%)"><input type="number" value={simForm.creditLimitChangePct} onChange={(e) => setSimForm({ ...simForm, creditLimitChangePct: Number(e.target.value) })} /></Field>
                </div>
                <button className="primary-button" type="submit">Run simulation</button>
              </form>
              {simResult ? (
                <div style={{ marginTop: 14, display: 'grid', gap: 8 }}>
                  <StatusBadge status={simResult.mode} />
                  <div className="snapshot-list">
                    <div><span>Baseline Net</span><strong className="mono">₹{simResult.baseline.net.toLocaleString('en-IN')}</strong></div>
                    <div><span>Projected Net (Estimate)</span><strong className="mono">₹{simResult.projected.net.toLocaleString('en-IN')}</strong></div>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 10, color: 'var(--ink-soft)' }}>
                    {simResult.assumptions.map((a) => <li key={a}>{a}</li>)}
                  </ul>
                </div>
              ) : null}
            </section>
          </div>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">DIGITAL BUSINESS TWIN</div><h2>Multi-station comparison &amp; benchmarking</h2></div></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Station</th><th>Liters Sold</th><th>Fuel Revenue</th><th>Tanks</th></tr></thead>
                <tbody>
                  {data.multiStationIntelligence.map((s) => (
                    <tr key={s.id}><td><strong>{s.name}</strong><span className="table-subline mono">{s.code}</span></td><td className="mono">{s.litersSold.toLocaleString()} L</td><td className="mono">₹{s.fuelRevenue.toLocaleString('en-IN')}</td><td className="mono">{s.tankCount}</td></tr>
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
