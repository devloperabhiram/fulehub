'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, Wallet } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';
import { ExportCsvButton } from '@/components/enterprise-ui';

type BillingPayload = {
  summary: {
    totalPayments: number;
    successfulPayments: number;
    failedPayments: number;
    pendingPayments: number;
    totalCollected: string;
    outstandingAmount: string;
    totalRefunded: string;
  };
  payments: Array<{
    id: string;
    organizationName: string;
    transactionRef: string;
    invoiceNumber: string;
    amount: string;
    taxAmount: string;
    paymentMethod: string;
    gateway: string;
    status: string;
    createdAt: string;
  }>;
  refunds: Array<{ id: string; organizationName: string; amount: string; reason: string; status: string; createdAt: string }>;
};

type OrgOption = { id: string; name: string };

export default function SuperAdminBillingPage() {
  const [data, setData] = useState<BillingPayload | null>(null);
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [form, setForm] = useState({ organizationId: '', amount: 2999, paymentMethod: 'UPI', gateway: 'RPAY', status: 'SUCCESS' });
  const [refundForm, setRefundForm] = useState({ paymentId: '', amount: 0, reason: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [b, o] = await Promise.all([
        apiRequest<BillingPayload>('super-admin/billing'),
        apiRequest<OrgOption[]>('organizations'),
      ]);
      setData(b);
      setOrgs(o);
      if (o[0] && !form.organizationId) setForm((f) => ({ ...f, organizationId: o[0].id }));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load billing data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function recordPayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('super-admin/billing/payments', { method: 'POST', body: JSON.stringify(form) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment.');
    }
  }

  async function submitRefund(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('super-admin/billing/refunds', { method: 'POST', body: JSON.stringify(refundForm) });
      setRefundForm({ paymentId: '', amount: 0, reason: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund request failed.');
    }
  }

  async function resolveRefund(id: string, status: 'APPROVED' | 'REJECTED' | 'PROCESSED') {
    try {
      await apiRequest(`super-admin/billing/refunds/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund action failed.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / BILLING & PAYMENTS"
        title="Billing, Invoices & Refunds"
        description="Track transactions across UPI, cards, net banking, and R-Pay, manage GST invoices, and approve refunds."
        action={
          <div className="heading-actions">
            <ExportCsvButton filename="fuelverse-payments.csv" rows={data?.payments ?? []} />
            <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>
          </div>
        }
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Loading billing ledger" /> : null}

      {data ? (
        <>
          <div className="stats-grid">
            <StatCard label="Total Collected" value={`₹${Number(data.summary.totalCollected).toLocaleString('en-IN')}`} detail={`${data.summary.successfulPayments} successful payments`} icon={<Wallet size={19} />} tone="mint" />
            <StatCard label="Outstanding" value={`₹${Number(data.summary.outstandingAmount).toLocaleString('en-IN')}`} detail={`${data.summary.pendingPayments} pending invoices`} icon={<Wallet size={19} />} tone="amber" />
            <StatCard label="Failed Payments" value={data.summary.failedPayments} detail="Require follow-up" icon={<Wallet size={19} />} tone="violet" />
            <StatCard label="Total Refunded" value={`₹${Number(data.summary.totalRefunded).toLocaleString('en-IN')}`} detail="Approved & processed" icon={<Wallet size={19} />} tone="blue" />
          </div>

          <div className="content-grid two-columns">
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">RECORD TRANSACTION</div><h2>Log invoice payment</h2></div><Plus size={18} className="section-title-icon" /></div>
              <form onSubmit={recordPayment} className="stack-form">
                <Field label="Organisation">
                  <select value={form.organizationId} onChange={(e) => setForm({ ...form, organizationId: e.target.value })} required>
                    <option value="">Select organisation</option>
                    {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </select>
                </Field>
                <div className="form-two-col">
                  <Field label="Amount (₹)"><input type="number" min={1} value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} required /></Field>
                  <Field label="Method">
                    <select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}>
                      <option value="UPI">UPI</option>
                      <option value="CREDIT_CARD">Credit Card</option>
                      <option value="DEBIT_CARD">Debit Card</option>
                      <option value="NET_BANKING">Net Banking</option>
                      <option value="WALLET">Wallet</option>
                    </select>
                  </Field>
                </div>
                <div className="form-two-col">
                  <Field label="Gateway"><input value={form.gateway} onChange={(e) => setForm({ ...form, gateway: e.target.value })} /></Field>
                  <Field label="Status">
                    <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                      <option value="SUCCESS">SUCCESS</option>
                      <option value="PENDING">PENDING</option>
                      <option value="FAILED">FAILED</option>
                    </select>
                  </Field>
                </div>
                <button className="primary-button" type="submit" disabled={!form.organizationId}>Record payment &amp; invoice</button>
              </form>
            </section>

            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">REFUND WORKFLOW</div><h2>Initiate refund request</h2></div></div>
              <form onSubmit={submitRefund} className="stack-form">
                <Field label="Successful payment">
                  <select value={refundForm.paymentId} onChange={(e) => {
                    const p = data.payments.find((x) => x.id === e.target.value);
                    setRefundForm({ ...refundForm, paymentId: e.target.value, amount: p ? Number(p.amount) : 0 });
                  }} required>
                    <option value="">Select payment</option>
                    {data.payments.filter((p) => p.status === 'SUCCESS').map((p) => (
                      <option key={p.id} value={p.id}>{p.invoiceNumber} · {p.organizationName} (₹{p.amount})</option>
                    ))}
                  </select>
                </Field>
                <Field label="Refund amount (₹)"><input type="number" min={1} value={refundForm.amount} onChange={(e) => setRefundForm({ ...refundForm, amount: Number(e.target.value) })} required /></Field>
                <Field label="Reason"><input value={refundForm.reason} onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })} placeholder="Duplicate charge / plan downgrade" required /></Field>
                <button className="primary-button" type="submit" disabled={!refundForm.paymentId}>Submit refund request</button>
              </form>
            </section>
          </div>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">PAYMENT TRANSACTIONS</div><h2>Invoices &amp; receipts</h2></div></div>
            {data.payments.length === 0 ? <div className="inline-empty">No transactions recorded yet.</div> : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Invoice / Ref</th><th>Organisation</th><th>Amount (GST)</th><th>Method</th><th>Gateway</th><th>Status</th><th>Date</th></tr></thead>
                  <tbody>
                    {data.payments.map((p) => (
                      <tr key={p.id}>
                        <td><strong className="mono">{p.invoiceNumber}</strong><span className="table-subline mono">{p.transactionRef}</span></td>
                        <td>{p.organizationName}</td>
                        <td>₹{p.amount} <span className="table-subline">GST ₹{p.taxAmount}</span></td>
                        <td>{p.paymentMethod}</td>
                        <td>{p.gateway}</td>
                        <td><StatusBadge status={p.status.toLowerCase()} /></td>
                        <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">REFUND APPROVALS</div><h2>Refund queue</h2></div></div>
            {data.refunds.length === 0 ? <div className="inline-empty">No refund requests.</div> : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Organisation</th><th>Amount</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    {data.refunds.map((r) => (
                      <tr key={r.id}>
                        <td><strong>{r.organizationName}</strong></td>
                        <td>₹{r.amount}</td>
                        <td>{r.reason}</td>
                        <td><StatusBadge status={r.status.toLowerCase()} /></td>
                        <td>
                          <div className="table-actions">
                            {r.status === 'PENDING' ? (
                              <>
                                <button className="text-action" onClick={() => void resolveRefund(r.id, 'APPROVED')}>Approve</button>
                                <button className="text-action" onClick={() => void resolveRefund(r.id, 'REJECTED')}>Reject</button>
                              </>
                            ) : null}
                            {r.status === 'APPROVED' ? <button className="text-action" onClick={() => void resolveRefund(r.id, 'PROCESSED')}>Mark Processed</button> : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
