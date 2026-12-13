'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CreditCard, Plus, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type Plan = {
  id: string;
  name: string;
  description: string | null;
  monthlyPrice: string;
  quarterlyPrice: string;
  annualPrice: string;
  trialDays: number;
  maxStations: number;
  maxUsers: number;
  supportLevel: string;
  status: string;
};

type OrgSubscription = {
  id: string;
  organizationId: string;
  organizationName: string;
  planName: string;
  billingCycle: string;
  status: string;
  amount: string;
  discountPercent: string;
  currentPeriodEnd: string;
};

type OrgOption = { id: string; name: string };

export default function SuperAdminSubscriptionsPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscriptions, setSubscriptions] = useState<OrgSubscription[]>([]);
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [planForm, setPlanForm] = useState({
    name: '',
    description: '',
    monthlyPrice: 2999,
    quarterlyPrice: 8499,
    annualPrice: 29999,
    trialDays: 14,
    maxStations: 5,
    maxUsers: 25,
    storageLimitMb: 5120,
    apiLimitMonthly: 250000,
    supportLevel: 'PRIORITY',
  });
  const [assignForm, setAssignForm] = useState({ organizationId: '', planId: '', billingCycle: 'MONTHLY', status: 'ACTIVE', discountPercent: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [subRes, orgList] = await Promise.all([
        apiRequest<{ plans: Plan[]; subscriptions: OrgSubscription[] }>('super-admin/subscriptions'),
        apiRequest<OrgOption[]>('organizations'),
      ]);
      setPlans(subRes.plans);
      setSubscriptions(subRes.subscriptions);
      setOrgs(orgList);
      if (orgList[0] && !assignForm.organizationId) setAssignForm((f) => ({ ...f, organizationId: orgList[0].id }));
      if (subRes.plans[0] && !assignForm.planId) setAssignForm((f) => ({ ...f, planId: subRes.plans[0].id }));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load subscriptions.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function createPlan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('super-admin/plans', { method: 'POST', body: JSON.stringify(planForm) });
      setPlanForm({ ...planForm, name: '', description: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create plan.');
    }
  }

  async function assignSub(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('super-admin/subscriptions', { method: 'POST', body: JSON.stringify(assignForm) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign subscription.');
    }
  }

  async function updateSubStatus(id: string, status: string) {
    try {
      await apiRequest(`super-admin/subscriptions/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update subscription.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / SUBSCRIPTION & PLAN MANAGEMENT"
        title="Subscription Plans & Tenant Lifecycle"
        description="Build SaaS pricing tiers, configure trials and station limits, and manage organisation subscriptions."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="content-grid two-columns">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">CREATE PLAN</div><h2>New subscription tier</h2></div><CreditCard size={18} className="section-title-icon" /></div>
          <form onSubmit={createPlan} className="stack-form">
            <div className="form-two-col">
              <Field label="Plan name"><input value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} placeholder="Enterprise Multi-Pump" required /></Field>
              <Field label="Support level"><input value={planForm.supportLevel} onChange={(e) => setPlanForm({ ...planForm, supportLevel: e.target.value })} /></Field>
            </div>
            <Field label="Description"><input value={planForm.description} onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })} placeholder="Full forecourt + ERP + AI BI" /></Field>
            <div className="form-two-col">
              <Field label="Monthly (₹)"><input type="number" min={0} value={planForm.monthlyPrice} onChange={(e) => setPlanForm({ ...planForm, monthlyPrice: Number(e.target.value) })} /></Field>
              <Field label="Annual (₹)"><input type="number" min={0} value={planForm.annualPrice} onChange={(e) => setPlanForm({ ...planForm, annualPrice: Number(e.target.value) })} /></Field>
            </div>
            <div className="form-two-col">
              <Field label="Max stations"><input type="number" min={1} value={planForm.maxStations} onChange={(e) => setPlanForm({ ...planForm, maxStations: Number(e.target.value) })} /></Field>
              <Field label="Trial days"><input type="number" min={0} value={planForm.trialDays} onChange={(e) => setPlanForm({ ...planForm, trialDays: Number(e.target.value) })} /></Field>
            </div>
            <button className="primary-button" type="submit"><Plus size={15} />Create plan</button>
          </form>
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">ASSIGN SUBSCRIPTION</div><h2>Subscribe organisation</h2></div></div>
          <form onSubmit={assignSub} className="stack-form">
            <Field label="Organisation">
              <select value={assignForm.organizationId} onChange={(e) => setAssignForm({ ...assignForm, organizationId: e.target.value })} required>
                <option value="">Select organisation</option>
                {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
            <Field label="Plan">
              <select value={assignForm.planId} onChange={(e) => setAssignForm({ ...assignForm, planId: e.target.value })} required>
                <option value="">Select plan</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name} (₹{p.monthlyPrice}/mo)</option>)}
              </select>
            </Field>
            <div className="form-two-col">
              <Field label="Billing cycle">
                <select value={assignForm.billingCycle} onChange={(e) => setAssignForm({ ...assignForm, billingCycle: e.target.value })}>
                  <option value="MONTHLY">MONTHLY</option>
                  <option value="QUARTERLY">QUARTERLY</option>
                  <option value="ANNUAL">ANNUAL</option>
                </select>
              </Field>
              <Field label="Initial status">
                <select value={assignForm.status} onChange={(e) => setAssignForm({ ...assignForm, status: e.target.value })}>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="TRIAL">TRIAL</option>
                </select>
              </Field>
            </div>
            <Field label="Discount (%)"><input type="number" min={0} max={100} value={assignForm.discountPercent} onChange={(e) => setAssignForm({ ...assignForm, discountPercent: Number(e.target.value) })} /></Field>
            <button className="primary-button" type="submit" disabled={!assignForm.organizationId || !assignForm.planId}>Assign subscription</button>
          </form>
        </section>
      </div>

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">PRICING CATALOG</div><h2>Available plans</h2></div></div>
        {loading ? <LoadingCard label="Loading plans" /> : plans.length === 0 ? <div className="inline-empty">No subscription plans created yet.</div> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Plan</th><th>Monthly</th><th>Quarterly</th><th>Annual</th><th>Limits</th><th>Trial</th><th>Status</th></tr></thead>
              <tbody>
                {plans.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.name}</strong><span className="table-subline">{p.description || p.supportLevel}</span></td>
                    <td>₹{p.monthlyPrice}</td><td>₹{p.quarterlyPrice}</td><td>₹{p.annualPrice}</td>
                    <td>{p.maxStations} stn · {p.maxUsers} usr</td>
                    <td>{p.trialDays} days</td>
                    <td><StatusBadge status={p.status.toLowerCase()} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">ACTIVE TENANT SUBSCRIPTIONS</div><h2>Organisation subscriptions</h2></div></div>
        {subscriptions.length === 0 ? <div className="inline-empty">No organisation subscriptions assigned yet.</div> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Organisation</th><th>Plan</th><th>Cycle</th><th>Amount</th><th>Ends</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {subscriptions.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.organizationName}</strong></td>
                    <td>{s.planName}</td>
                    <td>{s.billingCycle}</td>
                    <td>₹{s.amount}</td>
                    <td>{new Date(s.currentPeriodEnd).toLocaleDateString()}</td>
                    <td><StatusBadge status={s.status.toLowerCase()} /></td>
                    <td>
                      <div className="table-actions">
                        {s.status === 'ACTIVE' ? <button className="text-action" onClick={() => void updateSubStatus(s.id, 'PAUSED')}>Pause</button> : null}
                        {s.status === 'PAUSED' ? <button className="text-action" onClick={() => void updateSubStatus(s.id, 'ACTIVE')}>Resume</button> : null}
                        {s.status !== 'CANCELLED' ? <button className="text-action" onClick={() => void updateSubStatus(s.id, 'CANCELLED')}>Cancel</button> : null}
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
  );
}
