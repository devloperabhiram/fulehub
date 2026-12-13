'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Globe, Plus, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type Listing = { id: string; name: string; category: string; city: string; state: string; verified: boolean; summary: string };
type Enquiry = { id: string; providerName: string; subject: string; details: string; status: string; createdAt: string };

export default function BusinessMarketplacePage() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ listingId: '', subject: '', details: '' });

  async function load() {
    setLoading(true);
    try {
      const res = await apiRequest<{ listings: Listing[]; enquiries: Enquiry[] }>('business/marketplace');
      setListings(res.listings);
      setEnquiries(res.enquiries);
      if (res.listings[0] && !form.listingId) setForm((f) => ({ ...f, listingId: res.listings[0].id }));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load marketplace.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function submitEnquiry(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/marketplace/enquiries', { method: 'POST', body: JSON.stringify(form) });
      setForm({ ...form, subject: '', details: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit enquiry.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="BUSINESS MARKETPLACE"
        title="Verified Suppliers, CA & Maintenance Directory"
        description="Browse verified lubricant distributors, petrol pump accounting CAs, and calibration/fire-safety service providers, and send quotation enquiries."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">SERVICE ENQUIRY</div><h2>Request quotation / booking</h2></div><Plus size={18} /></div>
          <form onSubmit={submitEnquiry} className="stack-form">
            <Field label="Provider"><select value={form.listingId} onChange={(e) => setForm({ ...form, listingId: e.target.value })} required>{listings.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
            <Field label="Subject"><input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Annual calibration & GST audit quote" required /></Field>
            <Field label="Details"><textarea rows={3} value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} required /></Field>
            <button className="primary-button" type="submit"><Globe size={15} />Send enquiry</button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">VERIFIED PROVIDERS</div><h2>Directory ({listings.length})</h2></div></div>
          {loading && !listings.length ? <LoadingCard label="Loading verified providers" /> : (
            <div className="table-wrap"><table className="data-table"><thead><tr><th>Provider</th><th>Category</th><th>Location</th><th>Status</th></tr></thead><tbody>{listings.map((l) => <tr key={l.id}><td><strong>{l.name}</strong><span className="table-subline">{l.summary}</span></td><td>{l.category}</td><td>{l.city}, {l.state}</td><td><StatusBadge status={l.verified ? 'verified' : 'pending'} /></td></tr>)}</tbody></table></div>
          )}
        </section>
      </div>

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">MY ENQUIRIES</div><h2>Quotation requests ({enquiries.length})</h2></div></div>
        {enquiries.length === 0 ? <div className="inline-empty">No marketplace enquiries sent yet.</div> : (
          <div className="table-wrap"><table className="data-table"><thead><tr><th>Provider</th><th>Subject</th><th>Status</th><th>Date</th></tr></thead><tbody>{enquiries.map((e) => <tr key={e.id}><td><strong>{e.providerName}</strong></td><td>{e.subject}</td><td><StatusBadge status={e.status} /></td><td className="mono">{new Date(e.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table></div>
        )}
      </section>
    </div>
  );
}
