'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { LifeBuoy, Plus, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';
import { DetailDrawer } from '@/components/enterprise-ui';

type Ticket = {
  id: string;
  ticketCode: string;
  organizationName: string | null;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  assignedAdminName: string | null;
  createdAt: string;
};

type Message = { id: string; ticketId: string; senderName: string; body: string; isInternal: boolean; createdAt: string };
type OrgOption = { id: string; name: string };

export default function SuperAdminSupportPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [reply, setReply] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [form, setForm] = useState({ organizationId: '', subject: '', description: '', category: 'TECHNICAL', priority: 'MEDIUM' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [res, orgList] = await Promise.all([
        apiRequest<{ tickets: Ticket[]; messages: Message[] }>('super-admin/support'),
        apiRequest<OrgOption[]>('organizations'),
      ]);
      setTickets(res.tickets);
      setMessages(res.messages);
      setOrgs(orgList);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load support centre.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function createTicket(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('super-admin/support', {
        method: 'POST',
        body: JSON.stringify({ ...form, organizationId: form.organizationId || undefined }),
      });
      setForm({ organizationId: '', subject: '', description: '', category: 'TECHNICAL', priority: 'MEDIUM' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create ticket.');
    }
  }

  async function setStatus(id: string, status: string) {
    try {
      await apiRequest(`super-admin/support/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update ticket.');
    }
  }

  async function sendReply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected || !reply.trim()) return;
    try {
      await apiRequest(`super-admin/support/${selected.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: reply, isInternal }),
      });
      setReply('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post reply.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / SUPPORT CENTRE"
        title="Customer & Tenant Support"
        description="Manage platform tickets, priorities, escalation status, internal notes, and resolution threads."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">NEW TICKET</div><h2>Open support case</h2></div><LifeBuoy size={18} className="section-title-icon" /></div>
          <form onSubmit={createTicket} className="stack-form">
            <Field label="Organisation (optional)">
              <select value={form.organizationId} onChange={(e) => setForm({ ...form, organizationId: e.target.value })}>
                <option value="">Platform-level</option>
                {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
            <Field label="Subject"><input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} required /></Field>
            <div className="form-two-col">
              <Field label="Category">
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  <option value="TECHNICAL">Technical</option>
                  <option value="ACCOUNT">Account</option>
                  <option value="PAYMENT">Payment</option>
                  <option value="SUBSCRIPTION">Subscription</option>
                  <option value="MODULE">Module</option>
                </select>
              </Field>
              <Field label="Priority">
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </Field>
            </div>
            <Field label="Description"><textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required /></Field>
            <button className="primary-button" type="submit"><Plus size={15} />Create ticket</button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">TICKET QUEUE</div><h2>Support tickets ({tickets.length})</h2></div></div>
          {loading ? <LoadingCard label="Loading support tickets" /> : tickets.length === 0 ? <div className="inline-empty">No support tickets logged.</div> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Ticket</th><th>Organisation</th><th>Priority</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {tickets.map((t) => (
                    <tr key={t.id}>
                      <td><button className="text-action" style={{ padding: 0 }} onClick={() => setSelected(t)}><strong>{t.ticketCode} · {t.subject}</strong></button><span className="table-subline">{t.category}</span></td>
                      <td>{t.organizationName ?? 'Platform'}</td>
                      <td><StatusBadge status={t.priority.toLowerCase()} /></td>
                      <td><StatusBadge status={t.status.toLowerCase()} /></td>
                      <td>
                        <div className="table-actions">
                          {t.status !== 'RESOLVED' ? <button className="text-action" onClick={() => void setStatus(t.id, 'RESOLVED')}>Resolve</button> : null}
                          <button className="text-action" onClick={() => setSelected(t)}>Thread</button>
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

      <DetailDrawer open={Boolean(selected)} title={selected ? `${selected.ticketCode} · ${selected.subject}` : ''} subtitle={selected?.category} onClose={() => setSelected(null)}>
        {selected ? (
          <div className="stack-form">
            <p style={{ margin: 0, fontSize: 11, lineHeight: 1.6 }}>{selected.description}</p>
            <div style={{ display: 'grid', gap: 8 }}>
              {messages.filter((m) => m.ticketId === selected.id).map((m) => (
                <div key={m.id} className="data-note" style={{ flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                    <strong>{m.senderName} {m.isInternal ? '(Internal Note)' : ''}</strong>
                    <span>{new Date(m.createdAt).toLocaleTimeString()}</span>
                  </div>
                  <span>{m.body}</span>
                </div>
              ))}
            </div>
            <form onSubmit={sendReply} className="stack-form">
              <Field label="Response or internal note"><textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} required /></Field>
              <label className="scope-option"><input type="checkbox" checked={isInternal} onChange={(e) => setIsInternal(e.target.checked)} /><span>Internal Admin note (hidden from customer)</span></label>
              <button className="primary-button" type="submit">Post message</button>
            </form>
          </div>
        ) : null}
      </DetailDrawer>
    </div>
  );
}
