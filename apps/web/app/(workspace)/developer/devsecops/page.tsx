'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';

type ScanRow = {
  id: string;
  scanType: string;
  targetScope: string;
  status: string;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  findings: Array<{ severity: string; title: string; detail: string }>;
  createdAt: string;
};

type SecurityIncident = {
  id: string;
  title: string;
  severity: string;
  category: string;
  status: string;
  remediationPlan: string | null;
  createdAt: string;
};

type DevSecOpsPayload = {
  scans: ScanRow[];
  incidents: SecurityIncident[];
  sbom: { apiPackages: number; webPackages: number; totalPackages: number };
};

const SCAN_TYPES = ['SAST', 'DAST', 'SCA', 'SECRET_SCAN', 'CONTAINER', 'SBOM', 'CERTIFICATES'] as const;

export default function DeveloperDevSecOpsPage() {
  const [data, setData] = useState<DevSecOpsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyScan, setBusyScan] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [incForm, setIncForm] = useState({ title: '', severity: 'HIGH' as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL', category: 'APPLICATION', remediationPlan: '' });

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<DevSecOpsPayload>('developer/devsecops'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load DevSecOps centre.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function runScan(scanType: (typeof SCAN_TYPES)[number]) {
    setBusyScan(scanType);
    setError('');
    try {
      await apiRequest('developer/devsecops/scans', { method: 'POST', body: JSON.stringify({ scanType }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan failed.');
    } finally {
      setBusyScan(null);
    }
  }

  async function createIncident(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('developer/devsecops/incidents', { method: 'POST', body: JSON.stringify(incForm) });
      setIncForm({ title: '', severity: 'HIGH', category: 'APPLICATION', remediationPlan: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create security incident.');
    }
  }

  async function updateIncident(id: string, status: 'INVESTIGATING' | 'APPROVED' | 'RESOLVED') {
    setError('');
    try {
      await apiRequest(`developer/devsecops/incidents/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update incident.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SECURITY & RELIABILITY / DEVSECOPS CENTRE"
        title="DevSecOps & Supply Chain Security"
        description="SAST, DAST, SCA, secret leakage detection, SBOM inventory, certificate hygiene, and approval-gated security incident response."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />

      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Loading DevSecOps scanners & SBOM" /> : null}

      {data ? (
        <>
          <div className="stats-grid three-stat-grid">
            <StatCard label="SBOM packages tracked" value={data.sbom.totalPackages} detail={`API ${data.sbom.apiPackages} · Web ${data.sbom.webPackages}`} icon={<ShieldCheck size={19} />} tone="mint" />
            <StatCard label="Recorded scans" value={data.scans.length} detail="SAST / DAST / SCA / Secrets" icon={<ShieldCheck size={19} />} tone="blue" />
            <StatCard label="Security incidents" value={data.incidents.filter((i) => i.status !== 'RESOLVED').length} detail="Open & remediating" icon={<ShieldAlert size={19} />} tone="amber" />
          </div>

          <section className="glass-card content-card">
            <div className="section-title-row"><div><div className="eyebrow">SECURITY SCANNERS</div><h2>Run DevSecOps assessment</h2></div></div>
            <div className="heading-actions">
              {SCAN_TYPES.map((t) => (
                <button key={t} className="primary-button small-button" disabled={busyScan !== null} onClick={() => void runScan(t)}>
                  <ShieldCheck size={13} />
                  {busyScan === t ? `Scanning ${t}…` : t.replace('_', ' ')}
                </button>
              ))}
            </div>
          </section>

          <div className="content-grid org-grid">
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">SECURITY RESPONSE</div><h2>Create security incident</h2></div><Plus size={18} className="section-title-icon" /></div>
              <form onSubmit={createIncident} className="stack-form">
                <Field label="Incident title"><input value={incForm.title} onChange={(e) => setIncForm({ ...incForm, title: e.target.value })} placeholder="Dependency CVE advisory review" required /></Field>
                <div className="form-two-col">
                  <Field label="Severity">
                    <select value={incForm.severity} onChange={(e) => setIncForm({ ...incForm, severity: e.target.value as typeof incForm.severity })}>
                      <option value="LOW">LOW</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="HIGH">HIGH</option>
                      <option value="CRITICAL">CRITICAL</option>
                    </select>
                  </Field>
                  <Field label="Category"><input value={incForm.category} onChange={(e) => setIncForm({ ...incForm, category: e.target.value })} /></Field>
                </div>
                <Field label="Remediation plan"><textarea rows={2} value={incForm.remediationPlan} onChange={(e) => setIncForm({ ...incForm, remediationPlan: e.target.value })} placeholder="Patch & verification steps" /></Field>
                <button className="primary-button" type="submit"><ShieldAlert size={14} />Open security incident</button>
              </form>
            </section>

            <section className="glass-card content-card table-panel">
              <div className="section-title-row"><div><div className="eyebrow">INCIDENT WORKFLOW</div><h2>Security incidents &amp; approvals</h2></div></div>
              {data.incidents.length === 0 ? <div className="inline-empty">No security incidents logged.</div> : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Incident</th><th>Severity</th><th>Status</th><th>Actions</th></tr></thead>
                    <tbody>
                      {data.incidents.map((inc) => (
                        <tr key={inc.id}>
                          <td><strong>{inc.title}</strong><span className="table-subline">{inc.category} · {inc.remediationPlan || 'No plan set'}</span></td>
                          <td><StatusBadge status={inc.severity} /></td>
                          <td><StatusBadge status={inc.status === 'RESOLVED' ? 'healthy' : inc.status === 'APPROVED' ? 'active' : 'warning'} /></td>
                          <td>
                            <div className="table-actions">
                              {inc.status === 'OPEN' ? <button className="text-action" onClick={() => void updateIncident(inc.id, 'INVESTIGATING')}>Investigate</button> : null}
                              {inc.status === 'INVESTIGATING' ? <button className="text-action" onClick={() => void updateIncident(inc.id, 'APPROVED')}>Approve Fix</button> : null}
                              {inc.status !== 'RESOLVED' ? <button className="text-action" onClick={() => void updateIncident(inc.id, 'RESOLVED')}>Resolve</button> : null}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">SCAN RESULTS</div><h2>Recent DevSecOps scan reports</h2></div></div>
            {data.scans.length === 0 ? <div className="inline-empty">Run a security scanner above to view findings.</div> : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Scan Type</th><th>Status</th><th>Findings (C/H/M/L)</th><th>Summary</th><th>Time</th></tr></thead>
                  <tbody>
                    {data.scans.map((s) => (
                      <tr key={s.id}>
                        <td className="mono"><strong>{s.scanType}</strong></td>
                        <td><StatusBadge status={s.status === 'PASS' ? 'healthy' : s.status === 'WARN' ? 'warning' : 'unavailable'} /></td>
                        <td className="mono">{s.criticalCount} / {s.highCount} / {s.mediumCount} / {s.lowCount}</td>
                        <td>{s.findings[0]?.title ?? '—'}</td>
                        <td className="mono">{new Date(s.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
