'use client';

import { useEffect, useState } from 'react';
import { Building2, Fuel, LockKeyhole, ShieldCheck, Users } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { ErrorCard, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';

type Summary = { panel: string; metrics: { assignedOrganizations: number; accessibleStations: number } };
type AssignedOrganization = { id: string; name: string; slug: string; status: string; stationCount: number };
type AssignedStation = { id: string; organizationName: string; name: string; code: string; status: string; scopeType: string };

export default function AdminPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [organizations, setOrganizations] = useState<AssignedOrganization[]>([]);
  const [stations, setStations] = useState<AssignedStation[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const perms = user?.adminPermissions ?? [];

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [metrics, orgs, stns] = await Promise.all([
          perms.includes('dashboard.read') ? apiRequest<Summary>('dashboard/summary') : Promise.resolve(null),
          perms.includes('organizations.read') ? apiRequest<AssignedOrganization[]>('admins/assigned-organizations') : Promise.resolve([]),
          perms.includes('stations.read') ? apiRequest<AssignedStation[]>('admins/assigned-stations') : Promise.resolve([]),
        ]);
        if (!active) return;
        setSummary(metrics);
        setOrganizations(orgs);
        setStations(stns);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load Admin workspace.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [perms]);

  return (
    <div className="page-stack">
      <PageHeader eyebrow="ADMINISTRATION / ASSIGNED SCOPE" title="Admin workspace" description="View the organisations and stations assigned to your administrator account." />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !error ? <LoadingCard label="Loading assigned access from PostgreSQL" /> : null}
      <div className="stats-grid two-stat-grid">
        <StatCard label="Assigned organisations" value={summary?.metrics.assignedOrganizations ?? '—'} detail="Within your current access scope" icon={<Building2 size={19} />} tone="mint" />
        <StatCard label="Accessible stations" value={summary?.metrics.accessibleStations ?? '—'} detail="Stations within assigned scopes" icon={<Users size={19} />} tone="blue" />
      </div>

      {perms.includes('organizations.read') ? (
        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">YOUR ASSIGNMENTS</div><h2>Assigned organisations</h2><p>Only scopes granted by the Super Admin appear here.</p></div><Building2 size={19} className="section-title-icon" /></div>
          {organizations.length === 0 && !loading ? <div className="inline-empty">No organisations have been assigned to this Admin account.</div> : (
            <div className="table-wrap"><table className="data-table"><thead><tr><th>Organisation</th><th>Stations</th><th>Status</th></tr></thead><tbody>{organizations.map((org) => <tr key={org.id}><td><strong>{org.name}</strong><span className="table-subline">/{org.slug}</span></td><td>{org.stationCount}</td><td><StatusBadge status={org.status.toLowerCase()} /></td></tr>)}</tbody></table></div>
          )}
        </section>
      ) : null}

      {perms.includes('stations.read') ? (
        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">STATION ACCESS</div><h2>Assigned stations</h2><p>Organisation-wide and station-specific grants from PostgreSQL.</p></div><Fuel size={19} className="section-title-icon" /></div>
          {stations.length === 0 && !loading ? <div className="inline-empty">No stations are assigned to this Admin account.</div> : (
            <div className="table-wrap"><table className="data-table"><thead><tr><th>Station</th><th>Organisation</th><th>Code</th><th>Scope</th><th>Status</th></tr></thead><tbody>{stations.map((st) => <tr key={st.id}><td><strong>{st.name}</strong></td><td>{st.organizationName}</td><td>{st.code}</td><td>{st.scopeType}</td><td><StatusBadge status={st.status.toLowerCase()} /></td></tr>)}</tbody></table></div>
          )}
        </section>
      ) : null}

      <section className="glass-card content-card admin-scope-card"><div className="scope-lock"><LockKeyhole size={20} /></div><div><h2>Your permissions are managed centrally</h2><p>The Super Admin controls your organisation/station scope and permissions ({perms.join(', ') || 'none'}). You cannot elevate your own role or access platform engineering controls.</p></div><ShieldCheck className="scope-shield" size={24} /></section>
    </div>
  );
}
