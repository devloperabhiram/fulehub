'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { HeartHandshake, Plus, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type Customer = { id: string; fullName: string; phone: string | null; segment: string; loyaltyPoints: number; walletBalance: number; totalSpend: number };
type Engagement = { id: string; customerName: string | null; kind: string; title: string; detail: string | null; pointsDelta: number; createdAt: string };

export default function BusinessCrmPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [engagements, setEngagements] = useState<Engagement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [custForm, setCustForm] = useState({ fullName: '', phone: '', email: '', segment: 'REGULAR' as 'REGULAR' | 'PREMIUM' | 'CORPORATE' | 'AT_RISK' });
  const [engForm, setEngForm] = useState({ customerId: '', kind: 'OFFER' as 'RECEIPT' | 'OFFER' | 'COUPON' | 'FEEDBACK' | 'COMPLAINT', title: '', detail: '', pointsDelta: 25 });

  async function load() {
    setLoading(true);
    try {
      const res = await apiRequest<{ customers: Customer[]; engagements: Engagement[] }>('business/crm');
      setCustomers(res.customers);
      setEngagements(res.engagements);
      if (res.customers[0] && !engForm.customerId) setEngForm((f) => ({ ...f, customerId: res.customers[0].id }));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load CRM.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function addCustomer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/crm/customers', { method: 'POST', body: JSON.stringify(custForm) });
      setCustForm({ fullName: '', phone: '', email: '', segment: 'REGULAR' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add customer.');
    }
  }

  async function addEngagement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/crm/engagements', {
        method: 'POST',
        body: JSON.stringify({ ...engForm, ...(engForm.customerId ? {} : { customerId: undefined }) }),
      });
      setEngForm({ ...engForm, title: '', detail: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record engagement.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="CUSTOMER CRM & LOYALTY"
        title="Customer Profiles, Loyalty Points & Offers"
        description="Manage customer segments, digital receipts, loyalty wallets, promotional coupons, and feedback tracking."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="dev-two-col">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">CUSTOMER DIRECTORY</div><h2>Register customer</h2></div><Plus size={18} /></div>
          <form onSubmit={addCustomer} className="stack-form">
            <div className="form-two-col">
              <Field label="Full name"><input value={custForm.fullName} onChange={(e) => setCustForm({ ...custForm, fullName: e.target.value })} required /></Field>
              <Field label="Phone"><input value={custForm.phone} onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })} /></Field>
            </div>
            <Field label="Segment"><select value={custForm.segment} onChange={(e) => setCustForm({ ...custForm, segment: e.target.value as typeof custForm.segment })}><option value="REGULAR">REGULAR</option><option value="PREMIUM">PREMIUM</option><option value="CORPORATE">CORPORATE</option><option value="AT_RISK">AT_RISK</option></select></Field>
            <button className="primary-button" type="submit">Add customer</button>
          </form>
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">ENGAGEMENT &amp; LOYALTY</div><h2>Issue offer / receipt / points</h2></div><HeartHandshake size={18} /></div>
          <form onSubmit={addEngagement} className="stack-form">
            <div className="form-two-col">
              <Field label="Customer"><select value={engForm.customerId} onChange={(e) => setEngForm({ ...engForm, customerId: e.target.value })}><option value="">General campaign</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}</select></Field>
              <Field label="Type"><select value={engForm.kind} onChange={(e) => setEngForm({ ...engForm, kind: e.target.value as typeof engForm.kind })}><option value="OFFER">OFFER</option><option value="COUPON">COUPON</option><option value="RECEIPT">DIGITAL RECEIPT</option><option value="FEEDBACK">FEEDBACK</option><option value="COMPLAINT">COMPLAINT</option></select></Field>
            </div>
            <div className="form-two-col">
              <Field label="Title"><input value={engForm.title} onChange={(e) => setEngForm({ ...engForm, title: e.target.value })} required /></Field>
              <Field label="Points delta"><input type="number" value={engForm.pointsDelta} onChange={(e) => setEngForm({ ...engForm, pointsDelta: Number(e.target.value) })} /></Field>
            </div>
            <button className="primary-button" type="submit">Save engagement</button>
          </form>
        </section>
      </div>

      {loading && !customers.length ? <LoadingCard label="Loading CRM" /> : null}

      <div className="dev-two-col">
        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">CUSTOMERS</div><h2>Registered profiles ({customers.length})</h2></div></div>
          <div className="table-wrap"><table className="data-table"><thead><tr><th>Customer</th><th>Segment</th><th>Points</th><th>Wallet</th></tr></thead><tbody>{customers.map((c) => <tr key={c.id}><td><strong>{c.fullName}</strong><span className="table-subline">{c.phone ?? '—'}</span></td><td><StatusBadge status={c.segment} /></td><td className="mono">{c.loyaltyPoints} pts</td><td className="mono">₹{c.walletBalance}</td></tr>)}</tbody></table></div>
        </section>
        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">ACTIVITY</div><h2>Receipts, offers &amp; feedback</h2></div></div>
          <div className="table-wrap"><table className="data-table"><thead><tr><th>Title</th><th>Kind</th><th>Customer</th><th>Points</th></tr></thead><tbody>{engagements.map((e) => <tr key={e.id}><td><strong>{e.title}</strong></td><td><StatusBadge status={e.kind} /></td><td>{e.customerName ?? 'All'}</td><td className="mono">{e.pointsDelta}</td></tr>)}</tbody></table></div>
        </section>
      </div>
    </div>
  );
}
