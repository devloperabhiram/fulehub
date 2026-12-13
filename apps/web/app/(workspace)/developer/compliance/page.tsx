'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, Scale, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';

type CompliancePayload = {
  summary: { totalDependencies: number; securityScansRecorded: number; verifiedBackups: number; immutableAuditEntries: number };
  complianceControls: Array<{ control: string; standard: string; status: string; evidence: string }>;
};

export default function DeveloperCompliancePage() {
  const [data, setData] = useState<CompliancePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<CompliancePayload>('developer/packages-compliance'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load compliance posture.');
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
        eyebrow="DEVELOPER ADMINISTRATION / COMPLIANCE ENGINEERING"
        title="Compliance Engineering & Evidence"
        description="Automated verification of tamper-resistant audit logs, secret masking, RBAC tenant isolation, and release dual-approval gates."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />

      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Collecting compliance evidence" /> : null}

      {data ? (
        <>
          <div className="stats-grid three-stat-grid">
            <StatCard label="Immutable audit entries" value={data.summary.immutableAuditEntries} detail="SHA-256 hash chain" icon={<Scale size={19} />} tone="mint" />
            <StatCard label="Verified backups" value={data.summary.verifiedBackups} detail="Recovery evidence" icon={<ShieldCheck size={19} />} tone="blue" />
            <StatCard label="Security scans" value={data.summary.securityScansRecorded} detail="DevSecOps checks" icon={<ShieldCheck size={19} />} tone="violet" />
          </div>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">POLICY CONTROLS</div><h2>Engineering compliance matrix</h2></div></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Control</th><th>Standard</th><th>Status</th><th>Live Evidence</th></tr></thead>
                <tbody>
                  {data.complianceControls.map((c) => (
                    <tr key={c.control}>
                      <td><strong>{c.control}</strong></td>
                      <td className="mono">{c.standard}</td>
                      <td><StatusBadge status="healthy" /></td>
                      <td>{c.evidence}</td>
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
