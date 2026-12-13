'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, BellRing, Plus, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type Incident = {
  id: string;
  title: string;
  severity: string;
  serviceKey: string;
  status: string;
  rootCause: string | null;
  createdAt: string;
};

type AlertRow = {
  id: string;
  alertKey: string;
  title: string;
  source: string;
  severity: string;
  thresholdRule: string | null;
  currentValue: string | null;
  status: string;
  createdAt: string;
};

export default function DeveloperAlertsIncidentsPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ title: '', severity: 'SEV2', serviceKey: 'postgresql', rootCause: '' });

  async function load() {
    setLoading(true);
    try {
      const res = await apiRequest<{ incidents: Incident[]; alerts: AlertRow[] }>('developer/incidents');
      setIncidents(res.incidents);
      setAlerts(res.alerts);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load incidents and alerts.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function createIncident(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('developer/incidents', { method: 'POST', body: JSON.stringify(form) });
      setForm({ title: '', severity: 'SEV2', serviceKey: 'postgresql', rootCause: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open incident.');
    }
  }

  async function advanceIncident(id: string, status: string) {
    try {
      await apiRequest(`developer/incidents/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update incident.');
    }
  }

  async function updateAlert(id: string, status: string) {
    try {
      await apiRequest(`developer/alerts/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update alert.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="OVERVIEW / INCIDENTS & SYSTEM ALERTS"
        title="System Alerts & Incident Centre"
        description="Detect, assign, investigate, and resolve technical incidents and infrastructure threshold alerts."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">OPEN INCIDENT</div><h2>Report technical incident</h2></div><AlertTriangle size={18} className="section-title-icon" /></div>
          <form onSubmit={createIncident} className="stack-form">
            <Field label="Incident title"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Elevated PostgreSQL query latency" required /></Field>
            <div className="form-two-col">
              <Field label="Severity">
                <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
                  <option value="SEV1">SEV1 (Critical)</option>
                  <option value="SEV2">SEV2 (High)</option>
                  <option value="SEV3">SEV3 (Moderate)</option>
                  <option value="SEV4">SEV4 (Low)</option>
                </select>
              </Field>
              <Field label="Affected service">
                <select value={form.serviceKey} onChange={(e) => setForm({ ...form, serviceKey: e.target.value })}>
                  <option value="node">Node.js API</option>
                  <option value="postgresql">PostgreSQL</option>
                  <option value="firebase-auth">Firebase Auth</option>
                  <option value="python">Python Engine</option>
                  <option value="native">C/C++ Native Engine</option>
                  <option value="java">Java Engine</option>
                </select>
              </Field>
            </div>
            <Field label="Initial diagnosis / root cause"><textarea rows={3} value={form.rootCause} onChange={(e) => setForm({ ...form, rootCause: e.target.value })} /></Field>
            <button className="primary-button" type="submit"><Plus size={15} />Open incident</button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">INCIDENT TRACKER</div><h2>Active &amp; resolved incidents</h2></div><AlertTriangle size={18} className="section-title-icon" /></div>
          {loading ? <LoadingCard label="Loading incidents" /> : incidents.length === 0 ? <div className="inline-empty">No incidents logged. System nominal.</div> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Incident</th><th>Severity</th><th>Service</th><th>Status</th><th>Workflow</th></tr></thead>
                <tbody>
                  {incidents.map((inc) => (
                    <tr key={inc.id}>
                      <td><strong>{inc.title}</strong><span className="table-subline">{inc.rootCause || 'No notes'}</span></td>
                      <td><StatusBadge status={inc.severity} /></td>
                      <td className="mono">{inc.serviceKey}</td>
                      <td><StatusBadge status={inc.status} /></td>
                      <td>
                        <div className="table-actions">
                          {inc.status === 'OPEN' ? <button className="text-action" onClick={() => void advanceIncident(inc.id, 'INVESTIGATING')}>Investigate</button> : null}
                          {inc.status !== 'RESOLVED' ? <button className="text-action" onClick={() => void advanceIncident(inc.id, 'RESOLVED')}>Resolve</button> : null}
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
        <div className="section-title-row"><div><div className="eyebrow">ALERT THRESHOLDS</div><h2>System alerts</h2></div><BellRing size={18} className="section-title-icon" /></div>
        {alerts.length === 0 ? <div className="inline-empty">No triggered system alerts.</div> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Alert</th><th>Source</th><th>Severity</th><th>Rule</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {alerts.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.title}</strong><span className="table-subline mono">{a.alertKey}</span></td>
                    <td>{a.source}</td>
                    <td><StatusBadge status={a.severity} /></td>
                    <td className="mono">{a.thresholdRule ?? '—'}</td>
                    <td><StatusBadge status={a.status} /></td>
                    <td>
                      <div className="table-actions">
                        {a.status === 'ACTIVE' ? <button className="text-action" onClick={() => void updateAlert(a.id, 'ACKNOWLEDGED')}>Acknowledge</button> : null}
                        {a.status !== 'RESOLVED' ? <button className="text-action" onClick={() => void updateAlert(a.id, 'RESOLVED')}>Resolve</button> : null}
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
  );
}
