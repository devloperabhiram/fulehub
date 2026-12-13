'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Settings2 } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader } from '@/components/ui';

type DevPrefs = {
  themeAccent: string;
  refreshIntervalSec: number;
  defaultEnvironment: 'DEVELOPMENT' | 'TESTING' | 'STAGING' | 'PRODUCTION';
  sidebarCollapsed: boolean;
  compactTelemetry: boolean;
  timezone: string;
  language: string;
  sessionTimeoutMin: number;
};

export default function DeveloperSettingsPage() {
  const [prefs, setPrefs] = useState<DevPrefs | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<DevPrefs>('developer/settings')
      .then(setPrefs)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load settings.'));
  }, []);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!prefs) return;
    setSaving(true);
    setNotice('');
    try {
      const updated = await apiRequest<DevPrefs>('developer/settings', { method: 'PUT', body: JSON.stringify(prefs) });
      setPrefs(updated);
      setNotice('Developer panel preferences persisted to PostgreSQL.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save preferences.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="ADMINISTRATION / DEVELOPER PANEL SETTINGS"
        title="Command Centre Preferences"
        description="Customize monitoring refresh interval, default environment, timezone, and telemetry density."
      />
      {error ? <ErrorCard message={error} /> : null}
      {notice ? <div className="data-note"><CheckCircle2 size={15} /><span>{notice}</span></div> : null}
      {!prefs && !error ? <LoadingCard label="Loading developer preferences" /> : null}
      {prefs ? (
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">PREFERENCES</div><h2>Developer panel configuration</h2></div><Settings2 size={18} className="section-title-icon" /></div>
          <form onSubmit={save} className="stack-form">
            <div className="form-two-col">
              <Field label="Default environment">
                <select value={prefs.defaultEnvironment} onChange={(e) => setPrefs({ ...prefs, defaultEnvironment: e.target.value as DevPrefs['defaultEnvironment'] })}>
                  <option value="DEVELOPMENT">DEVELOPMENT</option>
                  <option value="TESTING">TESTING</option>
                  <option value="STAGING">STAGING</option>
                  <option value="PRODUCTION">PRODUCTION</option>
                </select>
              </Field>
              <Field label="Monitoring refresh interval (seconds)">
                <input type="number" min={5} max={300} value={prefs.refreshIntervalSec} onChange={(e) => setPrefs({ ...prefs, refreshIntervalSec: Number(e.target.value) })} />
              </Field>
            </div>
            <div className="form-two-col">
              <Field label="Timezone"><input value={prefs.timezone} onChange={(e) => setPrefs({ ...prefs, timezone: e.target.value })} /></Field>
              <Field label="Session timeout (minutes)"><input type="number" min={15} max={1440} value={prefs.sessionTimeoutMin} onChange={(e) => setPrefs({ ...prefs, sessionTimeoutMin: Number(e.target.value) })} /></Field>
            </div>
            <label className="scope-option"><input type="checkbox" checked={prefs.compactTelemetry} onChange={(e) => setPrefs({ ...prefs, compactTelemetry: e.target.checked })} /><span>Use compact telemetry table density</span></label>
            <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save command centre settings'}</button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
