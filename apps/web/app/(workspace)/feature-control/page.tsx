'use client';

import { useEffect, useState } from 'react';
import { Flag, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type FeatureFlag = {
  key: string;
  name: string;
  description: string;
  isEnabled: boolean;
  rolloutPercentage: number;
  scopeType: 'GLOBAL' | 'PLAN' | 'ORGANIZATION' | 'REGION';
  updatedAt: string;
};

export default function SuperAdminFeatureControlPage() {
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setFlags(await apiRequest<FeatureFlag[]>('super-admin/feature-flags'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load feature flags.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function toggleFlag(f: FeatureFlag) {
    try {
      await apiRequest(`super-admin/feature-flags/${f.key}`, {
        method: 'PATCH',
        body: JSON.stringify({ isEnabled: !f.isEnabled }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update flag.');
    }
  }

  async function updateRollout(f: FeatureFlag, rolloutPercentage: number) {
    try {
      await apiRequest(`super-admin/feature-flags/${f.key}`, {
        method: 'PATCH',
        body: JSON.stringify({ rolloutPercentage }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update rollout.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / FEATURE & ACCESS CONTROL"
        title="Platform Feature Flags"
        description="Control global feature switches, beta rollouts, rollout percentages, and maintenance switches with full audit logging."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">FEATURE REGISTRY</div><h2>Rollout controls</h2></div><Flag size={18} className="section-title-icon" /></div>
        {loading && !flags.length ? <LoadingCard label="Loading feature flags" /> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Feature</th><th>Scope</th><th>Rollout %</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {flags.map((f) => (
                  <tr key={f.key}>
                    <td><strong>{f.name}</strong><span className="table-subline">{f.description}</span></td>
                    <td>{f.scopeType}</td>
                    <td>
                      <select
                        className="compact-search-input"
                        style={{ minWidth: 85, height: 30 }}
                        value={f.rolloutPercentage}
                        onChange={(e) => void updateRollout(f, Number(e.target.value))}
                      >
                        {[0, 10, 25, 50, 75, 100].map((pct) => <option key={pct} value={pct}>{pct}%</option>)}
                      </select>
                    </td>
                    <td><StatusBadge status={f.isEnabled ? 'active' : 'suspended'} /></td>
                    <td><button className="text-action" onClick={() => void toggleFlag(f)}>{f.isEnabled ? 'Disable' : 'Enable'}</button></td>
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
