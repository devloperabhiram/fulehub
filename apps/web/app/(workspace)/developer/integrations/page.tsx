'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { KeyRound, Plug, Plus, RefreshCw, ShieldCheck, Unplug, Wrench } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { GuardrailBanner } from '@/components/developer-ui';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type IntegrationItem = {
  id: string;
  key: string;
  name: string;
  category: 'DEVELOPMENT' | 'CLOUD_INFRA' | 'OBSERVABILITY' | 'DATABASE' | 'BUSINESS';
  provider: string;
  endpointUrl: string | null;
  webhookUrl: string | null;
  authMode: string;
  version: string;
  status: string;
  hasSecret: boolean;
  secretFingerprint: string | null;
  lastCheckedAt: string | null;
  lastLatencyMs: number | null;
};

type IntegrationLog = {
  id: string;
  integrationKey: string;
  eventType: string;
  status: string;
  latencyMs: number | null;
  detail: string;
  createdAt: string;
};

const CATEGORIES = ['ALL', 'DEVELOPMENT', 'CLOUD_INFRA', 'OBSERVABILITY', 'DATABASE', 'BUSINESS'] as const;

export default function DeveloperIntegrationsPage() {
  const [items, setItems] = useState<IntegrationItem[]>([]);
  const [logs, setLogs] = useState<IntegrationLog[]>([]);
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('ALL');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({
    key: '',
    name: '',
    category: 'DEVELOPMENT' as IntegrationItem['category'],
    provider: '',
    endpointUrl: '',
    webhookUrl: '',
    authMode: 'API_KEY',
    secretValue: '',
  });
  const [rotateTarget, setRotateTarget] = useState('');
  const [rotateSecretValue, setRotateSecretValue] = useState('');

  async function load() {
    setLoading(true);
    try {
      const res = await apiRequest<{ integrations: IntegrationItem[]; logs: IntegrationLog[] }>('developer/integrations');
      setItems(res.integrations);
      setLogs(res.logs);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load integration hub.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(
    () => items.filter((item) => category === 'ALL' || item.category === category),
    [items, category],
  );

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('developer/integrations', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setForm({ key: '', name: '', category: 'DEVELOPMENT', provider: '', endpointUrl: '', webhookUrl: '', authMode: 'API_KEY', secretValue: '' });
      setNotice('Integration registered. Secret fingerprint stored safely without frontend exposure.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save integration.');
    }
  }

  async function testConnection(key: string) {
    setBusyKey(key);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ key: string; status: string; latencyMs: number; detail: string }>(`developer/integrations/${key}/test`, {
        method: 'POST',
      });
      setNotice(`${res.key}: ${res.status} (${res.latencyMs}ms) — ${res.detail}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setBusyKey(null);
    }
  }

  async function disconnect(key: string) {
    setBusyKey(key);
    setError('');
    try {
      await apiRequest(`developer/integrations/${key}/disconnect`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to disconnect integration.');
    } finally {
      setBusyKey(null);
    }
  }

  async function rotateSecret(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!rotateTarget) return;
    setError('');
    setNotice('');
    try {
      await apiRequest(`developer/integrations/${rotateTarget}/rotate-secret`, {
        method: 'POST',
        body: JSON.stringify({ secretValue: rotateSecretValue }),
      });
      setRotateTarget('');
      setRotateSecretValue('');
      setNotice('Secret rotated cleanly. Raw secret values are never returned to the frontend.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Secret rotation failed.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="ENGINEERING & SERVICES / INTEGRATION HUB"
        title="Deep Integration Hub"
        description="Connect Git repositories, Docker/Cloud infrastructure, OpenTelemetry/Prometheus/Sentry observability, databases, and external hardware/business APIs."
        action={
          <button className="secondary-button" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} />
            Refresh
          </button>
        }
      />

      <GuardrailBanner
        title="Secret Isolation & Honest Probes"
        detail="External credentials are hashed/masked and never exposed to the browser. Unconfigured integrations never show fake green status."
      />

      {error ? <ErrorCard message={error} /> : null}
      {notice ? <div className="data-note"><ShieldCheck size={15} /><span>{notice}</span></div> : null}

      <div className="tab-strip">
        {CATEGORIES.map((c) => (
          <button key={c} className={`tab-button ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>
            {c.replace('_', ' / ')}
          </button>
        ))}
      </div>

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row">
            <div><div className="eyebrow">REGISTER CONNECTOR</div><h2>Create or update integration</h2></div>
            <Plus size={18} className="section-title-icon" />
          </div>
          <form onSubmit={handleCreate} className="stack-form">
            <div className="form-two-col">
              <Field label="Connector key"><input className="mono" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} placeholder="github_enterprise" required /></Field>
              <Field label="Category">
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as IntegrationItem['category'] })}>
                  <option value="DEVELOPMENT">Development (Git)</option>
                  <option value="CLOUD_INFRA">Cloud & Infrastructure</option>
                  <option value="OBSERVABILITY">Observability (OTel/Prom/Sentry)</option>
                  <option value="DATABASE">Database</option>
                  <option value="BUSINESS">External Business / Hardware</option>
                </select>
              </Field>
            </div>
            <div className="form-two-col">
              <Field label="Display name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="GitHub Actions" required /></Field>
              <Field label="Provider"><input value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} placeholder="GitHub" required /></Field>
            </div>
            <Field label="Health / API endpoint URL (optional)"><input className="mono" value={form.endpointUrl} onChange={(e) => setForm({ ...form, endpointUrl: e.target.value })} placeholder="https://api.github.com/zen" /></Field>
            <Field label="Webhook URL (optional)"><input className="mono" value={form.webhookUrl} onChange={(e) => setForm({ ...form, webhookUrl: e.target.value })} placeholder="https://..." /></Field>
            <Field label="Credential / Secret (stored masked)"><input type="password" value={form.secretValue} onChange={(e) => setForm({ ...form, secretValue: e.target.value })} placeholder="Optional secret token" /></Field>
            <button className="primary-button" type="submit"><Plug size={15} />Save integration</button>
          </form>

          {rotateTarget ? (
            <form onSubmit={rotateSecret} className="stack-form" style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
              <div className="eyebrow">ROTATE CREDENTIAL: {rotateTarget}</div>
              <Field label="New secret token"><input type="password" value={rotateSecretValue} onChange={(e) => setRotateSecretValue(e.target.value)} required minLength={6} /></Field>
              <div className="heading-actions">
                <button className="primary-button small-button" type="submit"><KeyRound size={13} />Rotate secret</button>
                <button className="secondary-button small-button" type="button" onClick={() => setRotateTarget('')}>Cancel</button>
              </div>
            </form>
          ) : null}
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row">
            <div><div className="eyebrow">CONNECTOR DIRECTORY</div><h2>Configured &amp; available integrations ({filtered.length})</h2></div>
            <Wrench size={18} className="section-title-icon" />
          </div>
          {loading && !items.length ? <LoadingCard label="Loading integration registry" /> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Integration</th><th>Category</th><th>Credentials</th><th>Status</th><th>Controls</th></tr></thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.key}>
                      <td>
                        <strong>{item.name}</strong>
                        <span className="table-subline mono">{item.provider} · v{item.version}{item.lastLatencyMs ? ` · ${item.lastLatencyMs}ms` : ''}</span>
                      </td>
                      <td>{item.category}</td>
                      <td className="mono">{item.hasSecret ? item.secretFingerprint ?? '••••••••' : 'Not set'}</td>
                      <td><StatusBadge status={item.status === 'CONNECTED' ? 'healthy' : item.status === 'UNAVAILABLE' ? 'unavailable' : 'not_configured'} /></td>
                      <td>
                        <div className="table-actions">
                          <button className="text-action" disabled={busyKey === item.key} onClick={() => void testConnection(item.key)}>Test</button>
                          <button className="text-action" onClick={() => setRotateTarget(item.key)}>Rotate</button>
                          <button className="text-action" disabled={busyKey === item.key} onClick={() => void disconnect(item.key)} title="Disconnect"><Unplug size={13} /></button>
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
        <div className="section-title-row"><div><div className="eyebrow">INTEGRATION TELEMETRY</div><h2>Recent probe &amp; rotation logs</h2></div></div>
        {logs.length === 0 ? <div className="inline-empty">Run a connection test above to record integration diagnostics.</div> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Integration</th><th>Event</th><th>Status</th><th>Latency</th><th>Detail</th><th>Time</th></tr></thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="mono"><strong>{l.integrationKey}</strong></td>
                    <td className="mono">{l.eventType}</td>
                    <td><StatusBadge status={l.status === 'SUCCESS' ? 'healthy' : l.status === 'FAILED' ? 'unavailable' : 'warning'} /></td>
                    <td className="mono">{l.latencyMs ? `${l.latencyMs} ms` : '—'}</td>
                    <td>{l.detail}</td>
                    <td className="mono">{new Date(l.createdAt).toLocaleString()}</td>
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
