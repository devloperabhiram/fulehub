'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type EnvConfig = {
  id: string;
  envName: 'DEVELOPMENT' | 'TESTING' | 'STAGING' | 'PRODUCTION';
  configKey: string;
  configValue: string;
  isSecret: boolean;
  serviceScope: string;
  validationStatus: string;
  updatedAt: string;
};

type RuntimeCheck = { key: string; scope: string; status: string; masked: boolean; preview?: string };

export default function DeveloperEnvironmentsPage() {
  const [configs, setConfigs] = useState<EnvConfig[]>([]);
  const [runtimeChecks, setRuntimeChecks] = useState<RuntimeCheck[]>([]);
  const [selectedEnv, setSelectedEnv] = useState<'DEVELOPMENT' | 'TESTING' | 'STAGING' | 'PRODUCTION'>('PRODUCTION');
  const [form, setForm] = useState({ configKey: '', configValue: '', isSecret: false, serviceScope: 'API' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const res = await apiRequest<{ configs: EnvConfig[]; runtimeChecks: RuntimeCheck[] }>('developer/environments');
      setConfigs(res.configs);
      setRuntimeChecks(res.runtimeChecks);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load environment configs.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('developer/environments', {
        method: 'PUT',
        body: JSON.stringify({ envName: selectedEnv, ...form }),
      });
      setForm({ configKey: '', configValue: '', isSecret: false, serviceScope: 'API' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save environment variable.');
    }
  }

  const filtered = configs.filter((c) => c.envName === selectedEnv);

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="ENGINEERING / ENVIRONMENT & CONFIGURATION"
        title="Environment & Secret Governance"
        description="Manage Development, Testing, Staging, and Production configurations. Secrets are always masked and never displayed in plain text."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="tab-strip">
        {(['DEVELOPMENT', 'TESTING', 'STAGING', 'PRODUCTION'] as const).map((env) => (
          <button key={env} className={`tab-button ${selectedEnv === env ? 'active' : ''}`} onClick={() => setSelectedEnv(env)}>
            {env}
          </button>
        ))}
      </div>

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">UPSERT CONFIG ({selectedEnv})</div><h2>Add or rotate entry</h2></div><KeyRound size={18} className="section-title-icon" /></div>
          <form onSubmit={save} className="stack-form">
            <Field label="Configuration key"><input className="mono" value={form.configKey} onChange={(e) => setForm({ ...form, configKey: e.target.value.toUpperCase() })} placeholder="API_RATE_LIMIT_RPM" required /></Field>
            <Field label="Value (auto-masked if secret)"><input type={form.isSecret ? 'password' : 'text'} value={form.configValue} onChange={(e) => setForm({ ...form, configValue: e.target.value })} required /></Field>
            <Field label="Service scope"><input value={form.serviceScope} onChange={(e) => setForm({ ...form, serviceScope: e.target.value })} /></Field>
            <label className="scope-option"><input type="checkbox" checked={form.isSecret} onChange={(e) => setForm({ ...form, isSecret: e.target.checked })} /><span>Treat as masked secret</span></label>
            <button className="primary-button" type="submit"><Plus size={15} />Save configuration</button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">{selectedEnv} REGISTRY</div><h2>Configured entries</h2></div><ShieldCheck size={18} className="section-title-icon" /></div>
          {loading ? <LoadingCard label="Loading configurations" /> : filtered.length === 0 ? <div className="inline-empty">No custom entries stored for {selectedEnv} yet.</div> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Key</th><th>Value</th><th>Scope</th><th>Secret</th><th>Validation</th></tr></thead>
                <tbody>
                  {filtered.map((c) => (
                    <tr key={c.id}>
                      <td className="mono"><strong>{c.configKey}</strong></td>
                      <td className="mono">{c.isSecret ? '••••••••••••' : c.configValue}</td>
                      <td>{c.serviceScope}</td>
                      <td>{c.isSecret ? 'MASKED' : 'Plain'}</td>
                      <td><StatusBadge status={c.validationStatus} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">RUNTIME VALIDATION</div><h2>Live server environment check</h2><p>Secret values are never exposed over the API.</p></div></div>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Variable</th><th>Scope</th><th>Status</th><th>Visibility</th></tr></thead>
            <tbody>
              {runtimeChecks.map((r) => (
                <tr key={r.key}>
                  <td className="mono"><strong>{r.key}</strong></td>
                  <td>{r.scope}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td className="mono">{r.masked ? '•••••••• (Masked)' : r.preview}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
