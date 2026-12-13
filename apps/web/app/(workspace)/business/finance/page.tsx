'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, RotateCcw, Wallet } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ExportCsvButton } from '@/components/enterprise-ui';
import { ErrorCard, Field, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';

type FinancePayload = {
  summary: { totalInflow: number; totalOutflow: number; netCashFlow: number; gstTotal: number };
  entries: Array<{ id: string; registerType: string; direction: string; accountName: string; amount: number; gstAmount: number; paymentMode: string; description: string; isReconciled: boolean; isReversal: boolean; entryDate: string }>;
  statements: Array<{ id: string; channel: string; txnRef: string; amount: number; narration: string | null; matchStatus: string }>;
};

export default function BusinessFinancePage() {
  const [data, setData] = useState<FinancePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [entryForm, setEntryForm] = useState({
    registerType: 'CASH_BOOK' as 'CASH_BOOK' | 'BANK_BOOK' | 'SALES' | 'PURCHASE' | 'EXPENSE' | 'CREDIT_LEDGER' | 'GST',
    direction: 'INFLOW' as 'INFLOW' | 'OUTFLOW',
    accountName: 'Main Cash Register',
    amount: 0,
    gstAmount: 0,
    paymentMode: 'CASH' as 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER' | 'CREDIT',
    description: '',
  });
  const [stmtForm, setStmtForm] = useState({ channel: 'UPI' as 'BANK' | 'UPI' | 'CARD', txnRef: '', amount: 0, narration: '' });

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<FinancePayload>('business/finance'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Finance ERP.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function postEntry(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/finance/entries', { method: 'POST', body: JSON.stringify(entryForm) });
      setEntryForm({ ...entryForm, amount: 0, gstAmount: 0, description: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to post ledger entry.');
    }
  }

  async function reverseEntry(id: string) {
    if (!window.confirm('Post an offsetting reversal entry for this ledger transaction? Original records are preserved for audit compliance.')) return;
    try {
      await apiRequest(`business/finance/entries/${id}/reverse`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reversal failed.');
    }
  }

  async function matchStatement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/finance/statements', { method: 'POST', body: JSON.stringify(stmtForm) });
      setStmtForm({ ...stmtForm, txnRef: '', amount: 0, narration: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Statement matching failed.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="FINANCE & ACCOUNTING ERP · REVERSAL-SAFE LEDGER"
        title="Cash, Bank, GST & Reconciliation ERP"
        description="Maintain cash/bank/sales/purchase/expense/credit registers, match bank & UPI statements, export CSV reports, and handle corrections via audit-safe reversals."
        action={
          <div className="heading-actions">
            {data ? <ExportCsvButton filename="fuelverse-ledger.csv" rows={data.entries} /> : null}
            <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>
          </div>
        }
      />

      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Loading accounting ledger" /> : null}

      {data ? (
        <>
          <div className="stats-grid">
            <StatCard label="Total Inflow" value={`₹${data.summary.totalInflow.toLocaleString('en-IN')}`} detail="Approved inflows" icon={<Wallet size={19} />} tone="mint" />
            <StatCard label="Total Outflow" value={`₹${data.summary.totalOutflow.toLocaleString('en-IN')}`} detail="Approved outflows" icon={<Wallet size={19} />} tone="amber" />
            <StatCard label="Net Cash Flow" value={`₹${data.summary.netCashFlow.toLocaleString('en-IN')}`} detail="Inflow minus outflow" icon={<Wallet size={19} />} tone="blue" />
            <StatCard label="GST Recorded" value={`₹${data.summary.gstTotal.toLocaleString('en-IN')}`} detail="Tax ledger summary" icon={<Wallet size={19} />} tone="violet" />
          </div>

          <div className="dev-two-col">
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">LEDGER ENTRY</div><h2>Post accounting transaction</h2></div><Plus size={18} /></div>
              <form onSubmit={postEntry} className="stack-form">
                <div className="form-two-col">
                  <Field label="Register">
                    <select value={entryForm.registerType} onChange={(e) => setEntryForm({ ...entryForm, registerType: e.target.value as typeof entryForm.registerType })}>
                      <option value="CASH_BOOK">Cash Book</option>
                      <option value="BANK_BOOK">Bank Book</option>
                      <option value="SALES">Sales Register</option>
                      <option value="PURCHASE">Purchase Register</option>
                      <option value="EXPENSE">Expense Register</option>
                      <option value="CREDIT_LEDGER">Credit Ledger</option>
                      <option value="GST">GST Register</option>
                    </select>
                  </Field>
                  <Field label="Direction">
                    <select value={entryForm.direction} onChange={(e) => setEntryForm({ ...entryForm, direction: e.target.value as typeof entryForm.direction })}>
                      <option value="INFLOW">INFLOW</option>
                      <option value="OUTFLOW">OUTFLOW</option>
                    </select>
                  </Field>
                </div>
                <div className="form-two-col">
                  <Field label="Account"><input value={entryForm.accountName} onChange={(e) => setEntryForm({ ...entryForm, accountName: e.target.value })} required /></Field>
                  <Field label="Payment mode">
                    <select value={entryForm.paymentMode} onChange={(e) => setEntryForm({ ...entryForm, paymentMode: e.target.value as typeof entryForm.paymentMode })}>
                      <option value="CASH">CASH</option><option value="UPI">UPI</option><option value="CARD">CARD</option><option value="BANK_TRANSFER">BANK_TRANSFER</option><option value="CREDIT">CREDIT</option>
                    </select>
                  </Field>
                </div>
                <div className="form-two-col">
                  <Field label="Amount (₹)"><input type="number" step="0.01" value={entryForm.amount} onChange={(e) => setEntryForm({ ...entryForm, amount: Number(e.target.value) })} required /></Field>
                  <Field label="GST (₹)"><input type="number" step="0.01" value={entryForm.gstAmount} onChange={(e) => setEntryForm({ ...entryForm, gstAmount: Number(e.target.value) })} /></Field>
                </div>
                <Field label="Description"><input value={entryForm.description} onChange={(e) => setEntryForm({ ...entryForm, description: e.target.value })} required /></Field>
                <button className="primary-button" type="submit">Post ledger entry</button>
              </form>
            </section>

            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">STATEMENT RECONCILIATION</div><h2>Match Bank / UPI / Card entry</h2></div></div>
              <form onSubmit={matchStatement} className="stack-form">
                <div className="form-two-col">
                  <Field label="Channel"><select value={stmtForm.channel} onChange={(e) => setStmtForm({ ...stmtForm, channel: e.target.value as typeof stmtForm.channel })}><option value="UPI">UPI</option><option value="BANK">BANK</option><option value="CARD">CARD</option></select></Field>
                  <Field label="Txn Reference"><input className="mono" value={stmtForm.txnRef} onChange={(e) => setStmtForm({ ...stmtForm, txnRef: e.target.value })} required /></Field>
                </div>
                <Field label="Amount (₹)"><input type="number" step="0.01" value={stmtForm.amount} onChange={(e) => setStmtForm({ ...stmtForm, amount: Number(e.target.value) })} required /></Field>
                <Field label="Narration"><input value={stmtForm.narration} onChange={(e) => setStmtForm({ ...stmtForm, narration: e.target.value })} /></Field>
                <button className="primary-button" type="submit">Match statement row</button>
              </form>
            </section>
          </div>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">GENERAL LEDGER</div><h2>Recent entries ({data.entries.length})</h2></div></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Register / Account</th><th>Direction</th><th>Amount / GST</th><th>Reconciled</th><th>Action</th></tr></thead>
                <tbody>
                  {data.entries.map((entry) => (
                    <tr key={entry.id}>
                      <td><strong>{entry.registerType} · {entry.accountName}</strong><span className="table-subline">{entry.description}</span></td>
                      <td><StatusBadge status={entry.direction === 'INFLOW' ? 'healthy' : 'warning'} /></td>
                      <td className="mono">₹{entry.amount.toLocaleString('en-IN')} <span className="table-subline">GST ₹{entry.gstAmount}</span></td>
                      <td><StatusBadge status={entry.isReconciled ? 'verified' : 'pending'} /></td>
                      <td>{!entry.isReversal ? <button className="text-action" onClick={() => void reverseEntry(entry.id)}><RotateCcw size={12} /> Reverse</button> : 'Reversal'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
