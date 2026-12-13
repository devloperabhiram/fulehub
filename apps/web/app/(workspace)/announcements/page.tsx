'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Megaphone, Plus, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type Announcement = {
  id: string;
  title: string;
  body: string;
  category: string;
  targetRoles: string[];
  status: string;
  publishAt: string;
};

export default function SuperAdminAnnouncementsPage() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [form, setForm] = useState({ title: '', body: '', category: 'FEATURE', status: 'ACTIVE' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setItems(await apiRequest<Announcement[]>('super-admin/announcements'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load announcements.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('super-admin/announcements', { method: 'POST', body: JSON.stringify(form) });
      setForm({ title: '', body: '', category: 'FEATURE', status: 'ACTIVE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish announcement.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / ANNOUNCEMENTS"
        title="Platform Broadcasts & Notices"
        description="Publish scheduled maintenance notices, feature launches, billing updates, and security advisories."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">PUBLISH</div><h2>New announcement</h2></div><Megaphone size={18} className="section-title-icon" /></div>
          <form onSubmit={create} className="stack-form">
            <Field label="Headline"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></Field>
            <div className="form-two-col">
              <Field label="Category">
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  <option value="FEATURE">New Feature Launch</option>
                  <option value="MAINTENANCE">Scheduled Maintenance</option>
                  <option value="SUBSCRIPTION">Subscription Update</option>
                  <option value="SECURITY">Security Notice</option>
                </select>
              </Field>
              <Field label="Status">
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="ACTIVE">Publish Now</option>
                  <option value="SCHEDULED">Scheduled</option>
                  <option value="DRAFT">Draft</option>
                </select>
              </Field>
            </div>
            <Field label="Announcement body"><textarea rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required /></Field>
            <button className="primary-button" type="submit"><Plus size={15} />Save announcement</button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">HISTORY</div><h2>Platform announcements</h2></div></div>
          {loading ? <LoadingCard label="Loading announcements" /> : items.length === 0 ? <div className="inline-empty">No announcements created yet.</div> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Title</th><th>Category</th><th>Status</th><th>Published</th></tr></thead>
                <tbody>
                  {items.map((a) => (
                    <tr key={a.id}>
                      <td><strong>{a.title}</strong><span className="table-subline">{a.body.slice(0, 70)}</span></td>
                      <td>{a.category}</td>
                      <td><StatusBadge status={a.status.toLowerCase()} /></td>
                      <td>{new Date(a.publishAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
