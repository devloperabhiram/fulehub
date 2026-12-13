'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Bell, Plus, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type NotificationRow = {
  id: string;
  channel: string;
  category: string;
  title: string;
  message: string;
  deliveryStatus: string;
  organizationName: string | null;
  createdAt: string;
};

type OrgOption = { id: string; name: string };

export default function SuperAdminNotificationsPage() {
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [form, setForm] = useState({ channel: 'IN_APP', category: 'SYSTEM', title: '', message: '', organizationId: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [n, o] = await Promise.all([
        apiRequest<NotificationRow[]>('super-admin/notifications'),
        apiRequest<OrgOption[]>('organizations'),
      ]);
      setRows(n);
      setOrgs(o);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('super-admin/notifications', {
        method: 'POST',
        body: JSON.stringify({ ...form, organizationId: form.organizationId || undefined }),
      });
      setForm({ channel: 'IN_APP', category: 'SYSTEM', title: '', message: '', organizationId: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to dispatch notification.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / NOTIFICATIONS CENTRE"
        title="Platform Notifications & Delivery"
        description="Dispatch In-App, Email, SMS, or WhatsApp notifications and monitor delivery status."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">DISPATCH</div><h2>Send notification</h2></div><Bell size={18} className="section-title-icon" /></div>
          <form onSubmit={send} className="stack-form">
            <div className="form-two-col">
              <Field label="Channel">
                <select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
                  <option value="IN_APP">In-App</option>
                  <option value="EMAIL">Email</option>
                  <option value="SMS">SMS</option>
                  <option value="WHATSAPP">WhatsApp</option>
                </select>
              </Field>
              <Field label="Category">
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  <option value="SYSTEM">System</option>
                  <option value="PAYMENT">Payment</option>
                  <option value="SUBSCRIPTION">Subscription</option>
                  <option value="SECURITY">Security</option>
                </select>
              </Field>
            </div>
            <Field label="Target organisation (optional)">
              <select value={form.organizationId} onChange={(e) => setForm({ ...form, organizationId: e.target.value })}>
                <option value="">All organisations</option>
                {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
            <Field label="Title"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></Field>
            <Field label="Message"><textarea rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} required /></Field>
            <button className="primary-button" type="submit"><Plus size={15} />Dispatch notification</button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">DELIVERY LOG</div><h2>Recent notifications</h2></div></div>
          {loading ? <LoadingCard label="Loading notification log" /> : rows.length === 0 ? <div className="inline-empty">No notifications dispatched yet.</div> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Notification</th><th>Channel</th><th>Target</th><th>Status</th><th>Sent</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td><strong>{r.title}</strong><span className="table-subline">{r.message}</span></td>
                      <td>{r.channel}</td>
                      <td>{r.organizationName ?? 'All tenants'}</td>
                      <td><StatusBadge status={r.deliveryStatus.toLowerCase()} /></td>
                      <td>{new Date(r.createdAt).toLocaleString()}</td>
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
