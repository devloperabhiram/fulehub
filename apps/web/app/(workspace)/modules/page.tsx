'use client';

import { useEffect, useState } from 'react';
import { Boxes, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type PlatformModule = {
  key: string;
  name: string;
  category: string;
  description: string;
  version: string;
  isGloballyEnabled: boolean;
  dependencies: string[];
};

type OrgOption = { id: string; name: string };
type OrgModule = { organizationId: string; organizationName: string; moduleKey: string; isEnabled: boolean };

export default function SuperAdminModulesPage() {
  const [modules, setModules] = useState<PlatformModule[]>([]);
  const [assignments, setAssignments] = useState<OrgModule[]>([]);
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [selectedOrg, setSelectedOrg] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [modRes, orgList] = await Promise.all([
        apiRequest<{ modules: PlatformModule[]; organizationAssignments: OrgModule[] }>('super-admin/modules'),
        apiRequest<OrgOption[]>('organizations'),
      ]);
      setModules(modRes.modules);
      setAssignments(modRes.organizationAssignments);
      setOrgs(orgList);
      if (orgList[0] && !selectedOrg) setSelectedOrg(orgList[0].id);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform modules.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function toggleGlobal(m: PlatformModule) {
    try {
      await apiRequest(`super-admin/modules/${m.key}`, {
        method: 'PATCH',
        body: JSON.stringify({ isGloballyEnabled: !m.isGloballyEnabled }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update module.');
    }
  }

  async function toggleOrgModule(moduleKey: string, currentEnabled: boolean) {
    if (!selectedOrg) return;
    try {
      await apiRequest(`super-admin/organizations/${selectedOrg}/modules/${moduleKey}`, {
        method: 'PUT',
        body: JSON.stringify({ isEnabled: !currentEnabled }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dependency check or update failed.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / MODULE MANAGEMENT"
        title="FUELVERSE Module Entitlements"
        description="Enable or disable Fuel Operations, Tank, Inventory, Shift, Finance, HR, Fleet, CRM, and AI BI modules globally or per organisation."
        action={
          <div className="heading-actions">
            <select className="compact-search-input" value={selectedOrg} onChange={(e) => setSelectedOrg(e.target.value)}>
              <option value="">Select organisation to manage</option>
              {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
            <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>
          </div>
        }
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !modules.length ? <LoadingCard label="Loading module registry" /> : null}

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">15 CORE BUSINESS MODULES</div><h2>Module controls &amp; dependencies</h2></div><Boxes size={18} className="section-title-icon" /></div>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Module</th><th>Category</th><th>Version</th><th>Dependencies</th><th>Global Status</th><th>Org Entitlement</th></tr></thead>
            <tbody>
              {modules.map((m) => {
                const orgEntry = assignments.find((a) => a.organizationId === selectedOrg && a.moduleKey === m.key);
                const orgEnabled = orgEntry ? orgEntry.isEnabled : false;
                return (
                  <tr key={m.key}>
                    <td><strong>{m.name}</strong><span className="table-subline">{m.description}</span></td>
                    <td>{m.category}</td>
                    <td className="mono">v{m.version}</td>
                    <td className="mono">{m.dependencies.length ? m.dependencies.join(', ') : 'None'}</td>
                    <td>
                      <button className="text-action" onClick={() => void toggleGlobal(m)}>
                        <StatusBadge status={m.isGloballyEnabled ? 'active' : 'suspended'} />
                      </button>
                    </td>
                    <td>
                      {selectedOrg ? (
                        <button className="text-action" onClick={() => void toggleOrgModule(m.key, orgEnabled)}>
                          {orgEnabled ? 'Disable for org' : 'Enable for org'}
                        </button>
                      ) : <span className="muted-copy">Select org</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
