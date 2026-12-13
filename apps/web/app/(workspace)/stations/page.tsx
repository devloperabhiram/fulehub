'use client';

import { useEffect, useMemo, useState } from 'react';
import { Fuel, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';
import { ExportCsvButton } from '@/components/enterprise-ui';

type StationItem = {
  id: string;
  organizationId: string;
  organizationName: string;
  name: string;
  code: string;
  address: string | null;
  state: string | null;
  city: string | null;
  ownerName: string | null;
  managerName: string | null;
  status: string;
  createdAt: string;
};

export default function SuperAdminStationsPage() {
  const [stations, setStations] = useState<StationItem[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setStations(await apiRequest<StationItem[]>('super-admin/stations'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load stations.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stations.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q) || s.organizationName.toLowerCase().includes(q);
    });
  }, [stations, search, statusFilter]);

  async function toggleStatus(s: StationItem) {
    const next = s.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await apiRequest(`super-admin/stations/${s.id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update station.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / STATION MANAGEMENT"
        title="Petrol Pump & Station Directory"
        description="Monitor and manage all registered fuel retail outlets across every organisation."
        action={
          <div className="heading-actions">
            <input className="compact-search-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search station, code, org…" />
            <select className="compact-search-input" style={{ minWidth: 130 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="INACTIVE">Inactive</option>
            </select>
            <ExportCsvButton filename="fuelverse-stations.csv" rows={filtered} />
            <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>
          </div>
        }
      />
      {error ? <ErrorCard message={error} /> : null}
      <div className="stats-grid three-stat-grid">
        <StatCard label="Total Stations" value={stations.length} detail="Registered outlets" icon={<Fuel size={19} />} tone="mint" />
        <StatCard label="Active Stations" value={stations.filter((s) => s.status === 'ACTIVE').length} detail="Currently operational" icon={<Fuel size={19} />} tone="blue" />
        <StatCard label="Suspended / Inactive" value={stations.filter((s) => s.status !== 'ACTIVE').length} detail="Restricted outlets" icon={<Fuel size={19} />} tone="amber" />
      </div>

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">ALL OUTLETS</div><h2>Station inventory</h2></div><Fuel size={18} className="section-title-icon" /></div>
        {loading ? <LoadingCard label="Loading station directory" /> : filtered.length === 0 ? <div className="inline-empty">No stations match this filter.</div> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Station</th><th>Organisation</th><th>Code</th><th>Location</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.name}</strong><span className="table-subline">{s.address ?? 'Address not specified'}</span></td>
                    <td>{s.organizationName}</td>
                    <td className="mono">{s.code}</td>
                    <td>{[s.city, s.state].filter(Boolean).join(', ') || '—'}</td>
                    <td><StatusBadge status={s.status.toLowerCase()} /></td>
                    <td><button className="text-action" onClick={() => void toggleStatus(s)}>{s.status === 'ACTIVE' ? 'Suspend' : 'Activate'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
