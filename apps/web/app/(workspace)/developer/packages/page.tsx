'use client';

import { useEffect, useState } from 'react';
import { Package, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';

type PackagesPayload = {
  packages: Array<{ workspace: string; name: string; version: string; license: string }>;
  summary: { totalDependencies: number; securityScansRecorded: number; verifiedBackups: number; immutableAuditEntries: number };
};

export default function DeveloperPackagesPage() {
  const [data, setData] = useState<PackagesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<PackagesPayload>('developer/packages-compliance'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load package registry.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="DEVELOPER ADMINISTRATION / SDK & PACKAGE REGISTRY"
        title="SDK & Internal Package Registry"
        description="Inspect workspace package dependencies, pinned versions, and license compatibility across @fuelverse/api and @fuelverse/web."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />

      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Scanning workspace manifests" /> : null}

      {data ? (
        <>
          <div className="stats-grid two-stat-grid">
            <StatCard label="Registered dependencies" value={data.summary.totalDependencies} detail="Direct workspace packages" icon={<Package size={19} />} tone="mint" />
            <StatCard label="Security scans logged" value={data.summary.securityScansRecorded} detail="DevSecOps SCA / SBOM" icon={<Package size={19} />} tone="blue" />
          </div>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">SOFTWARE BILL OF MATERIALS</div><h2>Package versions &amp; licenses</h2></div></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Workspace</th><th>Package</th><th>Version</th><th>License</th></tr></thead>
                <tbody>
                  {data.packages.map((p, idx) => (
                    <tr key={`${p.workspace}-${p.name}-${idx}`}>
                      <td className="mono">{p.workspace}</td>
                      <td className="mono"><strong>{p.name}</strong></td>
                      <td className="mono">{p.version}</td>
                      <td><StatusBadge status={p.license} /></td>
                    </tr>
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
