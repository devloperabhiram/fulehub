'use client';

import { useEffect, useState } from 'react';
import { Flag, RefreshCw, ShieldAlert } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type FeatureFlag = {
  key: string;
  name: string;
  description: string;
  isEnabled: boolean;
  rolloutPercentage: number;
  scopeType: string;
  updatedAt: string;
};

export default function DeveloperFeatureFlagsPage() {
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setFlags(await apiRequest<FeatureFlag[]>('developer/feature-flags'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load feature flags.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function updateFlag(key: string, patch: { isEnabled?: boolean; rolloutPercentage?: number }) {
    setError('');
    try {
      await apiRequest(`developer/feature-flags/${key}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update feature flag.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="AUTOMATION & DEVELOPMENT / FEATURE FLAG ENGINEERING"
        title="Technical Feature Rollout & Kill Switches"
        description="Control canary rollout percentages, progressive delivery scopes, and instant technical kill switches."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />

      {error ? <ErrorCard message={error} /> : null}
      {loading && !flags.length ? <LoadingCard label="Loading engineering feature flags" /> : null}

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">ROLLOUT MATRIX</div><h2>Platform &amp; engineering flags</h2></div><Flag size={18} className="section-title-icon" /></div>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Flag Key</th><th>Scope</th><th>Rollout %</th><th>State</th><th>Controls</th></tr></thead>
            <tbody>
              {flags.map((flag) => (
                <tr key={flag.key}>
                  <td>
                    <strong>{flag.name}</strong>
                    <span className="table-subline mono">{flag.key} · {flag.description}</span>
                  </td>
                  <td><StatusBadge status={flag.scopeType} /></td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={flag.rolloutPercentage}
                        onChange={(e) => void updateFlag(flag.key, { rolloutPercentage: Number(e.target.value) })}
                      />
                      <span className="mono">{flag.rolloutPercentage}%</span>
                    </div>
                  </td>
                  <td><StatusBadge status={flag.isEnabled ? 'healthy' : 'unavailable'} /></td>
                  <td>
                    <button
                      className={flag.isEnabled ? 'secondary-button small-button' : 'primary-button small-button'}
                      onClick={() => void updateFlag(flag.key, { isEnabled: !flag.isEnabled })}
                    >
                      <ShieldAlert size={12} />
                      {flag.isEnabled ? 'Kill switch (Disable)' : 'Enable rollout'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
