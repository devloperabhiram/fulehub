'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, RefreshCw, Settings } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader } from '@/components/ui';

type SettingRow = { key: string; category: string; value: Record<string, unknown>; updatedAt: string };

export default function SuperAdminGlobalSettingsPage() {
  const [settings, setSettings] = useState<SettingRow[]>([]);
  const [general, setGeneral] = useState({ platformName: 'FUELVERSE', tagline: 'Fuel Retail Operating System', currency: 'INR', timezone: 'Asia/Kolkata', maintenanceMode: false });
  const [security, setSecurity] = useState({ passwordMinLength: 12, sessionExpiryHours: 8, maxFailedLoginAttempts: 5, enforceMfaForAdmins: true, ipAllowlistEnabled: false });
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const rows = await apiRequest<SettingRow[]>('super-admin/settings');
      setSettings(rows);
      const gen = rows.find((r) => r.key === 'general')?.value;
      const sec = rows.find((r) => r.key === 'security_policy')?.value;
      if (gen) setGeneral((prev) => ({ ...prev, ...gen }));
      if (sec) setSecurity((prev) => ({ ...prev, ...sec }));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load global settings.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function saveGeneral(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNotice('');
    try {
      await apiRequest('super-admin/settings', { method: 'PUT', body: JSON.stringify({ key: 'general', value: general }) });
      setNotice('General platform configuration saved.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    }
  }

  async function saveSecurity(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNotice('');
    try {
      await apiRequest('super-admin/settings', { method: 'PUT', body: JSON.stringify({ key: 'security_policy', value: security }) });
      setNotice('Platform security policy saved.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / GLOBAL SETTINGS"
        title="Platform-Wide Configuration"
        description="Configure branding, regional currency and timezone, maintenance mode, and enterprise security policies."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {notice ? <div className="data-note"><CheckCircle2 size={15} /><span>{notice}</span></div> : null}
      {loading && !settings.length ? <LoadingCard label="Loading platform settings" /> : null}

      <div className="content-grid two-columns">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">BRANDING &amp; REGIONAL</div><h2>General configuration</h2></div><Settings size={18} className="section-title-icon" /></div>
          <form onSubmit={saveGeneral} className="stack-form">
            <Field label="Platform name"><input value={general.platformName} onChange={(e) => setGeneral({ ...general, platformName: e.target.value })} /></Field>
            <Field label="Tagline"><input value={general.tagline} onChange={(e) => setGeneral({ ...general, tagline: e.target.value })} /></Field>
            <div className="form-two-col">
              <Field label="Currency"><input value={general.currency} onChange={(e) => setGeneral({ ...general, currency: e.target.value })} /></Field>
              <Field label="Timezone"><input value={general.timezone} onChange={(e) => setGeneral({ ...general, timezone: e.target.value })} /></Field>
            </div>
            <label className="scope-option"><input type="checkbox" checked={general.maintenanceMode} onChange={(e) => setGeneral({ ...general, maintenanceMode: e.target.checked })} /><span>Enable Platform Maintenance Mode</span></label>
            <button className="primary-button" type="submit">Save general settings</button>
          </form>
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">SECURITY &amp; ACCESS</div><h2>Security rules</h2></div></div>
          <form onSubmit={saveSecurity} className="stack-form">
            <div className="form-two-col">
              <Field label="Min password length"><input type="number" min={8} max={32} value={security.passwordMinLength} onChange={(e) => setSecurity({ ...security, passwordMinLength: Number(e.target.value) })} /></Field>
              <Field label="Session expiry (hours)"><input type="number" min={1} max={72} value={security.sessionExpiryHours} onChange={(e) => setSecurity({ ...security, sessionExpiryHours: Number(e.target.value) })} /></Field>
            </div>
            <Field label="Max failed logins before alert"><input type="number" min={3} max={20} value={security.maxFailedLoginAttempts} onChange={(e) => setSecurity({ ...security, maxFailedLoginAttempts: Number(e.target.value) })} /></Field>
            <label className="scope-option"><input type="checkbox" checked={security.enforceMfaForAdmins} onChange={(e) => setSecurity({ ...security, enforceMfaForAdmins: e.target.checked })} /><span>Require MFA for Admin accounts</span></label>
            <label className="scope-option"><input type="checkbox" checked={security.ipAllowlistEnabled} onChange={(e) => setSecurity({ ...security, ipAllowlistEnabled: e.target.checked })} /><span>Enforce IP allowlist policy</span></label>
            <button className="primary-button" type="submit">Save security policy</button>
          </form>
        </section>
      </div>
    </div>
  );
}
