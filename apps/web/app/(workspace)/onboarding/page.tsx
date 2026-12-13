'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, UserCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';
import { InvitationNotice, type InvitationDelivery } from '@/components/invitation-notice';

type Application = {
  id: string;
  organizationName: string;
  legalName: string | null;
  gstin: string | null;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string | null;
  state: string | null;
  city: string | null;
  stationCount: number;
  status: string;
  createdOrganizationId: string | null;
  createdAt: string;
};

export default function SuperAdminOnboardingPage() {
  const [apps, setApps] = useState<Application[]>([]);
  const [form, setForm] = useState({ organizationName: '', legalName: '', gstin: '', ownerName: '', ownerEmail: '', ownerPhone: '', state: '', city: '', stationCount: 1 });
  const [approvedInvite, setApprovedInvite] = useState<InvitationDelivery | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setApps(await apiRequest<Application[]>('super-admin/onboarding'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load onboarding queue.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function submitApp(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('super-admin/onboarding', { method: 'POST', body: JSON.stringify(form) });
      setForm({ organizationName: '', legalName: '', gstin: '', ownerName: '', ownerEmail: '', ownerPhone: '', state: '', city: '', stationCount: 1 });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit onboarding application.');
    }
  }

  async function review(id: string, status: 'IN_REVIEW' | 'DOCS_REQUESTED' | 'APPROVED' | 'REJECTED') {
    setApprovedInvite(null);
    try {
      const res = await apiRequest<{ ownerInvitation?: InvitationDelivery | null }>(`super-admin/onboarding/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (res.ownerInvitation) {
        setApprovedInvite(res.ownerInvitation);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to review application.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / ONBOARDING CENTRE"
        title="Business Onboarding & KYC"
        description="Verify petrol pump business registrations, GSTIN documents, and provision approved organisations in one workflow."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {approvedInvite ? (
        <InvitationNotice eyebrow="ORGANISATION APPROVED &amp; OWNER INVITED" invitation={approvedInvite} />
      ) : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">ONBOARDING WIZARD</div><h2>New application</h2></div><UserCheck size={18} className="section-title-icon" /></div>
          <form onSubmit={submitApp} className="stack-form">
            <Field label="Organisation name"><input value={form.organizationName} onChange={(e) => setForm({ ...form, organizationName: e.target.value })} required /></Field>
            <div className="form-two-col">
              <Field label="Legal name"><input value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} /></Field>
              <Field label="GSTIN"><input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} /></Field>
            </div>
            <div className="form-two-col">
              <Field label="Owner name"><input value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} required /></Field>
              <Field label="Owner email"><input type="email" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} required /></Field>
            </div>
            <div className="form-two-col">
              <Field label="State"><input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} /></Field>
              <Field label="Stations"><input type="number" min={1} value={form.stationCount} onChange={(e) => setForm({ ...form, stationCount: Number(e.target.value) })} /></Field>
            </div>
            <button className="primary-button" type="submit"><Plus size={15} />Submit application</button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">VERIFICATION QUEUE</div><h2>Applications ({apps.length})</h2></div></div>
          {loading ? <LoadingCard label="Loading onboarding queue" /> : apps.length === 0 ? <div className="inline-empty">No onboarding applications pending.</div> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Business</th><th>Owner</th><th>Location</th><th>Status</th><th>Decision</th></tr></thead>
                <tbody>
                  {apps.map((a) => (
                    <tr key={a.id}>
                      <td><strong>{a.organizationName}</strong><span className="table-subline mono">{a.gstin || 'No GSTIN'} · {a.stationCount} stn</span></td>
                      <td><strong>{a.ownerName}</strong><span className="table-subline">{a.ownerEmail}</span></td>
                      <td>{[a.city, a.state].filter(Boolean).join(', ') || '—'}</td>
                      <td><StatusBadge status={a.status.toLowerCase()} /></td>
                      <td>
                        <div className="table-actions">
                          {a.status !== 'APPROVED' && a.status !== 'REJECTED' ? (
                            <>
                              <button className="text-action" onClick={() => void review(a.id, 'APPROVED')}>Approve</button>
                              <button className="text-action" onClick={() => void review(a.id, 'DOCS_REQUESTED')}>Request Docs</button>
                              <button className="text-action" onClick={() => void review(a.id, 'REJECTED')}>Reject</button>
                            </>
                          ) : <span className="muted-copy">Completed</span>}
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
    </div>
  );
}
