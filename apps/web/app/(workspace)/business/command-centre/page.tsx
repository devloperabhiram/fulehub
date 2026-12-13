'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Droplets,
  Fuel,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useBusinessLanguage } from '@/lib/i18n';
import { MeterBar } from '@/components/enterprise-ui';
import { ErrorCard, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';

type CommandCentreData = {
  generatedAt: string;
  role: string;
  kpis: {
    stationsCount: number;
    totalLitersSold: number;
    totalFuelRevenue: number;
    readingsCount: number;
    lowStockTanksCount: number;
    pendingApprovals: number;
    openExceptions: number;
    openShifts: number;
    cashInflow: number;
    cashOutflow: number;
  };
  businessHealthScore: {
    total: number;
    rating: string;
    breakdown: Array<{ factor: string; score: number; max: number; basis: string }>;
  };
  morningBrief: {
    headline: string;
    highlights: string[];
    lowStockTanks: Array<{ id: string; tankCode: string; name: string; bookStockLiters: number; reorderLevelLiters: number }>;
  };
};

type SearchResult = {
  stations: Array<{ id: string; name: string; code: string }>;
  fleets: Array<{ id: string; name: string; status: string }>;
  suppliers: Array<{ id: string; name: string; category: string }>;
  exceptions: Array<{ id: string; code: string; title: string; status: string }>;
};

export default function BusinessCommandCentrePage() {
  const { t } = useBusinessLanguage();
  const [data, setData] = useState<CommandCentreData | null>(null);
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<CommandCentreData>('business/command-centre'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Business Command Centre.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function runSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!searchQ.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      setSearchResults(await apiRequest<SearchResult>(`business/search?q=${encodeURIComponent(searchQ)}`));
    } catch {
      // Ignore search failure
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={`FUELVERSE BUSINESS OS · ${t('softwareOnly').toUpperCase()}`}
        title={t('commandCentre')}
        description="Real-time operational overview, Owner Morning Brief, Explainable Business Health Score, and cross-module search powered purely by authorised software records."
        action={
          <div className="heading-actions">
            <Link href="/business/copilot" className="secondary-button">
              <Bot size={15} />
              {t('copilot')}
            </Link>
            <button className="primary-button" onClick={() => void load()} disabled={loading}>
              <RefreshCw size={15} />
              Refresh
            </button>
          </div>
        }
      />

      <form onSubmit={runSearch} className="glass-card content-card" style={{ padding: 14 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <Search size={16} style={{ opacity: 0.65 }} />
          <input
            className="compact-search-input"
            style={{ flex: 1, minWidth: 220 }}
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Unified cross-module search: stations, fleet accounts, suppliers, exception codes…"
          />
          <button className="secondary-button small-button" type="submit">Search records</button>
        </div>
        {searchResults ? (
          <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 11 }}>
            <span>Stations: <strong>{searchResults.stations.length}</strong></span>
            <span>Fleets: <strong>{searchResults.fleets.length}</strong></span>
            <span>Suppliers: <strong>{searchResults.suppliers.length}</strong></span>
            <span>Exceptions: <strong>{searchResults.exceptions.length}</strong></span>
          </div>
        ) : null}
      </form>

      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Loading Business Command Centre & Morning Brief" /> : null}

      {data ? (
        <>
          <div className="stats-grid">
            <StatCard label="Fuel sold (recorded)" value={`${data.kpis.totalLitersSold.toLocaleString('en-IN')} L`} detail={`${data.kpis.readingsCount} nozzle readings`} icon={<Fuel size={19} />} tone="mint" />
            <StatCard label="Fuel revenue (recorded)" value={`₹${data.kpis.totalFuelRevenue.toLocaleString('en-IN')}`} detail={`Inflow ₹${data.kpis.cashInflow.toLocaleString('en-IN')}`} icon={<Wallet size={19} />} tone="blue" />
            <StatCard label={t('healthScore')} value={`${data.businessHealthScore.total}/100`} detail={data.businessHealthScore.rating} icon={<Sparkles size={19} />} tone="violet" />
            <StatCard label="Exceptions & Approvals" value={`${data.kpis.openExceptions} / ${data.kpis.pendingApprovals}`} detail={`${data.kpis.lowStockTanksCount} low-stock tanks`} icon={<AlertTriangle size={19} />} tone="amber" />
          </div>

          <div className="content-grid two-columns">
            <section className="glass-card content-card">
              <div className="section-title-row">
                <div>
                  <div className="eyebrow">{t('morningBrief').toUpperCase()}</div>
                  <h2>{data.morningBrief.headline}</h2>
                </div>
                <Sparkles size={19} className="section-title-icon" />
              </div>
              <div className="action-list">
                {data.morningBrief.highlights.map((item) => (
                  <div className="data-note" key={item}>
                    <CheckCircle2 size={14} />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
              <div className="heading-actions" style={{ marginTop: 14 }}>
                <Link href="/business/fuel" className="secondary-button small-button">Record Nozzle Reading <ArrowUpRight size={13} /></Link>
                <Link href="/business/tanks" className="secondary-button small-button">Record Tank Dip <ArrowUpRight size={13} /></Link>
                <Link href="/business/exceptions" className="secondary-button small-button">Exception Centre <ArrowUpRight size={13} /></Link>
              </div>
            </section>

            <section className="glass-card content-card">
              <div className="section-title-row">
                <div>
                  <div className="eyebrow">EXPLAINABLE SCORE</div>
                  <h2>Business Health Breakdown</h2>
                  <p>Calculated transparently from stock, exceptions, approvals, and compliance deadlines.</p>
                </div>
                <ShieldCheck size={19} className="section-title-icon" />
              </div>
              <div style={{ display: 'grid', gap: 12 }}>
                {data.businessHealthScore.breakdown.map((b) => (
                  <div key={b.factor}>
                    <MeterBar label={`${b.factor} (${b.score}/${b.max} · ${b.basis})`} value={Math.round((b.score / b.max) * 100)} />
                  </div>
                ))}
              </div>
            </section>
          </div>

          {data.morningBrief.lowStockTanks.length > 0 ? (
            <section className="glass-card content-card table-panel">
              <div className="section-title-row"><div><div className="eyebrow">REORDER ATTENTION</div><h2>Low-stock tanks</h2></div><Droplets size={18} className="section-title-icon" /></div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Tank</th><th>Book Stock</th><th>Reorder Level</th><th>Status</th></tr></thead>
                  <tbody>
                    {data.morningBrief.lowStockTanks.map((tank) => (
                      <tr key={tank.id}>
                        <td><strong>{tank.name}</strong><span className="table-subline mono">{tank.tankCode}</span></td>
                        <td className="mono">{tank.bookStockLiters} L</td>
                        <td className="mono">{tank.reorderLevelLiters} L</td>
                        <td><StatusBadge status="warning" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
