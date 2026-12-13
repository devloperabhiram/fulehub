'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Bell, CheckCircle2, Flame, SlidersHorizontal } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useFirebaseSession } from '@/lib/use-firebase-session';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';
import { FirebaseAccountSecurity } from '@/components/firebase-account-security';

type PreferencesResponse = {
  preferences: {
    reducedMotion: boolean;
    compactTables: boolean;
    notificationsEnabled: boolean;
    defaultStationId: string | null;
    updatedAt: string;
  };
  firebase: {
    firestoreConfigured: boolean;
    rtdbConfigured: boolean;
    storageConfigured: boolean;
  };
  syncBackend: string;
};

export default function PreferencesPage() {
  const { user } = useAuth();
  const fbSession = useFirebaseSession(user);
  const [data, setData] = useState<PreferencesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  const [reducedMotion, setReducedMotion] = useState(false);
  const [compactTables, setCompactTables] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);

  useEffect(() => {
    apiRequest<PreferencesResponse>('workspace/preferences')
      .then((res) => {
        setData(res);
        setReducedMotion(res.preferences.reducedMotion);
        setCompactTables(res.preferences.compactTables);
        setNotificationsEnabled(res.preferences.notificationsEnabled);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load preferences.'))
      .finally(() => setLoading(false));
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSavedMsg('');
    try {
      const updated = await apiRequest<PreferencesResponse>('workspace/preferences', {
        method: 'PUT',
        body: JSON.stringify({ reducedMotion, compactTables, notificationsEnabled }),
      });
      setData(updated);
      setSavedMsg(`Saved to ${updated.syncBackend}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save preferences.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="WORKSPACE / PREFERENCES & SYNC"
        title="Workspace preferences"
        description="User interface preferences saved and synchronised across your active sessions."
      />

      {error ? <ErrorCard message={error} /> : null}
      {savedMsg ? <div className="data-note"><CheckCircle2 size={15} />{savedMsg}</div> : null}
      {loading ? <LoadingCard label="Loading preferences" /> : null}

      {data ? (
        <div className="content-grid two-columns">
          <section className="glass-card content-card">
            <div className="section-title-row">
              <div><div className="eyebrow">DISPLAY &amp; ALERTS</div><h2>Personal settings</h2><p>Sync status: <strong>Active</strong></p></div>
              <SlidersHorizontal size={19} className="section-title-icon" />
            </div>
            <form onSubmit={save} className="stack-form">
              <label className="scope-option">
                <input type="checkbox" checked={reducedMotion} onChange={(e) => setReducedMotion(e.target.checked)} />
                <span>Prefer reduced motion across dashboard transitions</span>
              </label>
              <label className="scope-option">
                <input type="checkbox" checked={compactTables} onChange={(e) => setCompactTables(e.target.checked)} />
                <span>Use compact row spacing in data tables</span>
              </label>
              <label className="scope-option">
                <input type="checkbox" checked={notificationsEnabled} onChange={(e) => setNotificationsEnabled(e.target.checked)} />
                <span>Enable workspace notification delivery</span>
              </label>
              <button className="primary-button" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save preferences'}
              </button>
            </form>
          </section>

          <section className="glass-card content-card">
            <div className="section-title-row">
              <div><div className="eyebrow">SESSION &amp; SYNC</div><h2>Realtime &amp; sync channels</h2><p>Live capability status for your session.</p></div>
              <Flame size={19} className="section-title-icon" />
            </div>
            <div className="snapshot-list">
              <div><span>Cloud preferences sync</span><StatusBadge status={data.firebase.firestoreConfigured ? 'healthy' : 'not_configured'} /></div>
              <div><span>Realtime presence</span><StatusBadge status={fbSession.rtdbConnected ? 'healthy' : data.firebase.rtdbConfigured ? 'active' : 'not_configured'} /></div>
              <div><span>Document storage vault</span><StatusBadge status={data.firebase.storageConfigured ? 'healthy' : 'not_configured'} /></div>
              <div><span>Account identity link</span><StatusBadge status={user?.firebaseLinked ? 'active' : 'not_configured'} /></div>
            </div>
            <div className="data-note">
              <Bell size={15} />
              Workspace preferences, notifications, and session presence synchronize automatically across active tabs.
            </div>
          </section>
        </div>
      ) : null}

      <FirebaseAccountSecurity />
    </div>
  );
}
