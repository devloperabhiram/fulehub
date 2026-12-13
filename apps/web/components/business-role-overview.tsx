'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowUpRight, Bot, Building2, Clock, Droplets, Fuel, ShieldAlert, Sparkles, Truck, Users, Wallet, Workflow } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useBusinessLanguage } from '@/lib/i18n';
import { ErrorCard, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';

type Summary = { panel: string; metrics: { organizations: number; stations: number; staffMembers: number } };
type StationRow = { id: string; organizationId: string; name: string; code: string; address: string | null; status: string };

export function BusinessRoleOverview({
  eyebrow,
  title,
  description,
  scopeNote,
}: {
  eyebrow: string;
  title: string;
  description: string;
  scopeNote: string;
}) {
  const { user } = useAuth();
  const { t } = useBusinessLanguage();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [stations, setStations] = useState<StationRow[]>([]);
  const [error, setError] = useState('');

  const role = user?.memberships[0]?.role ?? 'OWNER';

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const metrics = await apiRequest<Summary>('dashboard/summary');
        if (!active) return;
        setSummary(metrics);

        if (user?.memberships.length) {
          const stationGroups = await Promise.all(
            user.memberships.map((m) => apiRequest<StationRow[]>(`organizations/${m.organizationId}/stations`).catch(() => [])),
          );
          if (active) setStations(stationGroups.flat());
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load workspace summary.');
      }
    }
    void load();
    return () => { active = false; };
  }, [user]);

  const roleLinks =
    role === 'ATTENDANT'
      ? [
          { href: '/business/fuel', label: t('fuelOps'), sub: 'Record manual opening/closing nozzle readings', icon: Fuel },
          { href: '/business/shifts', label: t('shifts'), sub: 'View open shifts & handover notes', icon: Clock },
        ]
      : role === 'FLEET_CUSTOMER'
        ? [
            { href: '/business/fleet', label: t('fleet'), sub: 'Vehicles, credit limits & digital slips', icon: Truck },
            { href: '/business/intelligence', label: 'Fleet Intelligence', sub: 'Credit utilization & consumption trends', icon: Sparkles },
          ]
        : role === 'CUSTOMER'
          ? [{ href: '/business/crm', label: t('crm'), sub: 'Loyalty points, digital receipts & offers', icon: Sparkles }]
          : role === 'ACCOUNTANT'
            ? [
                { href: '/business/finance', label: t('finance'), sub: 'Cash/Bank/GST ledgers & statement matching', icon: Wallet },
                { href: '/business/shifts', label: t('shifts'), sub: 'Verify shift collections & variances', icon: Clock },
                { href: '/business/approvals', label: t('approvals'), sub: 'Approve or reject financial & credit items', icon: ShieldAlert },
                { href: '/business/documents', label: t('documents'), sub: 'CSV/Excel statement import & evidence locker', icon: Sparkles },
              ]
            : [
                { href: '/business/command-centre', label: t('commandCentre'), sub: `${t('morningBrief')} & ${t('healthScore')}`, icon: Sparkles },
                { href: '/business/copilot', label: t('copilot'), sub: 'English / हिन्दी / ଓଡ଼ିଆ AI Business Copilot', icon: Bot },
                { href: '/business/fuel', label: t('fuelOps'), sub: 'Dispensers, nozzles, pricing & manual readings', icon: Fuel },
                { href: '/business/tanks', label: t('tanks'), sub: 'Manual dip, density/temp & tanker deliveries', icon: Droplets },
                { href: '/business/shifts', label: t('shifts'), sub: 'Shift collections & supervisor/owner settlement', icon: Clock },
                { href: '/business/finance', label: t('finance'), sub: 'Cash/Bank/GST registers & reversal-safe ledger', icon: Wallet },
                { href: '/business/exceptions', label: t('exceptions'), sub: 'Variance investigation & approval workflows', icon: ShieldAlert },
                { href: '/business/intelligence', label: t('intelligence'), sub: 'Python demand forecast, What-If & Digital Twin', icon: Sparkles },
              ];

  return (
    <div className="page-stack">
      <PageHeader eyebrow={eyebrow} title={title} description={description} />
      {error ? <ErrorCard message={error} /> : null}
      {!summary && !error ? <LoadingCard label="Loading your organisation data" /> : null}
      <div className="stats-grid three-stat-grid">
        <StatCard label="Your organisations" value={summary?.metrics.organizations ?? '—'} detail="Active organisation memberships" icon={<Building2 size={19} />} tone="mint" />
        <StatCard label="Fuel stations" value={summary?.metrics.stations ?? '—'} detail="Stations in your organisations" icon={<Fuel size={19} />} tone="blue" />
        <StatCard label="Team members" value={summary?.metrics.staffMembers ?? '—'} detail="Manager, accounts, supervisor and attendant roles" icon={<Users size={19} />} tone="violet" />
      </div>

      <section className="glass-card content-card">
        <div className="section-title-row">
          <div>
            <div className="eyebrow">ROLE WORKBENCH · {t('softwareOnly').toUpperCase()}</div>
            <h2>Active modules for {role.replaceAll('_', ' ')}</h2>
          </div>
          <Sparkles size={19} className="section-title-icon" />
        </div>
        <div className="dev-two-col">
          {roleLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link href={item.href} key={item.href} className="action-row">
                <div className="action-icon mint"><Icon size={18} /></div>
                <div><strong>{item.label}</strong><span>{item.sub}</span></div>
                <ArrowUpRight size={16} />
              </Link>
            );
          })}
        </div>
      </section>

      {stations.length > 0 ? (
        <section className="glass-card content-card table-panel">
          <div className="section-title-row">
            <div><div className="eyebrow">ASSIGNED STATIONS</div><h2>Active stations</h2><p>Live station records retrieved from PostgreSQL for your organisation.</p></div>
            <Fuel size={19} className="section-title-icon" />
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Station</th><th>Code</th><th>Address</th><th>Status</th></tr></thead>
              <tbody>
                {stations.map((station) => (
                  <tr key={station.id}>
                    <td><strong>{station.name}</strong></td>
                    <td>{station.code}</td>
                    <td>{station.address ?? 'Not specified'}</td>
                    <td><StatusBadge status={station.status.toLowerCase()} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="glass-card owner-welcome">
        <div className="owner-welcome-icon"><Workflow size={23} /></div>
        <div>
          <div className="eyebrow">FUELVERSE BUSINESS OS</div>
          <h2>100% software-based petrol pump operations &amp; intelligence.</h2>
          <p>{scopeNote}</p>
        </div>
      </section>
    </div>
  );
}
