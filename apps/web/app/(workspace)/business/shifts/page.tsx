'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Clock, Plus, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type Station = { id: string; name: string };
type ShiftRow = {
  id: string;
  stationName: string;
  shiftName: string;
  shiftDate: string;
  status: string;
  cashCollected: number;
  upiCollected: number;
  cardCollected: number;
  creditCollected: number;
  expenseTotal: number;
  expectedSalesTotal: number;
  varianceAmount: number;
};

export default function BusinessShiftsPage() {
  const [stations, setStations] = useState<Station[]>([]);
  const [shifts, setShifts] = useState<ShiftRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openForm, setOpenForm] = useState({ stationId: '', shiftName: 'MORNING' as 'MORNING' | 'AFTERNOON' | 'NIGHT' | 'GENERAL', handoverNotes: '' });
  const [settleId, setSettleId] = useState('');
  const [settleForm, setSettleForm] = useState({ cashCollected: 0, upiCollected: 0, cardCollected: 0, creditCollected: 0, expenseTotal: 0, handoverNotes: '' });

  async function load() {
    setLoading(true);
    try {
      const [st, sh] = await Promise.all([apiRequest<Station[]>('business/stations'), apiRequest<ShiftRow[]>('business/shifts')]);
      setStations(st);
      setShifts(sh);
      if (st[0] && !openForm.stationId) setOpenForm((f) => ({ ...f, stationId: st[0].id }));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load shifts.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function openShift(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/shifts', { method: 'POST', body: JSON.stringify(openForm) });
      setOpenForm({ ...openForm, handoverNotes: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open shift.');
    }
  }

  async function settleShift(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!settleId) return;
    setError('');
    try {
      await apiRequest(`business/shifts/${settleId}/settle`, { method: 'POST', body: JSON.stringify(settleForm) });
      setSettleId('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to settle shift.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SHIFT MANAGEMENT · HANDOVERS & SETTLEMENT"
        title="Shift Operations & Cash/UPI Reconciliation"
        description="Open morning/afternoon/night shifts, record cash/UPI/card/credit collections and expenses, and route settlements through supervisor & owner verification."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />

      {error ? <ErrorCard message={error} /> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">SHIFT CONTROL</div><h2>{settleId ? 'Settle active shift' : 'Open new shift'}</h2></div><Clock size={18} /></div>
          {settleId ? (
            <form onSubmit={settleShift} className="stack-form">
              <div className="form-two-col">
                <Field label="Cash (₹)"><input type="number" step="0.01" value={settleForm.cashCollected} onChange={(e) => setSettleForm({ ...settleForm, cashCollected: Number(e.target.value) })} required /></Field>
                <Field label="UPI (₹)"><input type="number" step="0.01" value={settleForm.upiCollected} onChange={(e) => setSettleForm({ ...settleForm, upiCollected: Number(e.target.value) })} required /></Field>
              </div>
              <div className="form-two-col">
                <Field label="Card (₹)"><input type="number" step="0.01" value={settleForm.cardCollected} onChange={(e) => setSettleForm({ ...settleForm, cardCollected: Number(e.target.value) })} required /></Field>
                <Field label="Credit (₹)"><input type="number" step="0.01" value={settleForm.creditCollected} onChange={(e) => setSettleForm({ ...settleForm, creditCollected: Number(e.target.value) })} required /></Field>
              </div>
              <Field label="Shift expenses (₹)"><input type="number" step="0.01" value={settleForm.expenseTotal} onChange={(e) => setSettleForm({ ...settleForm, expenseTotal: Number(e.target.value) })} /></Field>
              <Field label="Handover notes"><textarea rows={2} value={settleForm.handoverNotes} onChange={(e) => setSettleForm({ ...settleForm, handoverNotes: e.target.value })} /></Field>
              <div className="heading-actions">
                <button className="primary-button" type="submit">Submit settlement</button>
                <button className="secondary-button" type="button" onClick={() => setSettleId('')}>Cancel</button>
              </div>
            </form>
          ) : (
            <form onSubmit={openShift} className="stack-form">
              <Field label="Station"><select value={openForm.stationId} onChange={(e) => setOpenForm({ ...openForm, stationId: e.target.value })} required>{stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
              <Field label="Shift window">
                <select value={openForm.shiftName} onChange={(e) => setOpenForm({ ...openForm, shiftName: e.target.value as typeof openForm.shiftName })}>
                  <option value="MORNING">MORNING</option>
                  <option value="AFTERNOON">AFTERNOON</option>
                  <option value="NIGHT">NIGHT</option>
                  <option value="GENERAL">GENERAL</option>
                </select>
              </Field>
              <Field label="Handover notes"><textarea rows={2} value={openForm.handoverNotes} onChange={(e) => setOpenForm({ ...openForm, handoverNotes: e.target.value })} /></Field>
              <button className="primary-button" type="submit"><Plus size={15} />Open shift</button>
            </form>
          )}
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">SHIFT REGISTER</div><h2>Shift history ({shifts.length})</h2></div></div>
          {loading && !shifts.length ? <LoadingCard label="Loading shifts" /> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Shift</th><th>Collections (Cash/UPI/Card/Credit)</th><th>Variance</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {shifts.map((s) => (
                    <tr key={s.id}>
                      <td><strong>{s.shiftName} · {s.stationName}</strong><span className="table-subline mono">{new Date(s.shiftDate).toLocaleDateString()}</span></td>
                      <td className="mono">₹{s.cashCollected} / ₹{s.upiCollected} / ₹{s.cardCollected} / ₹{s.creditCollected}</td>
                      <td className="mono">₹{s.varianceAmount}</td>
                      <td><StatusBadge status={s.status === 'APPROVED' ? 'healthy' : s.status === 'OPEN' ? 'active' : 'warning'} /></td>
                      <td>
                        {s.status === 'OPEN' ? <button className="text-action" onClick={() => setSettleId(s.id)}>Settle</button> : '—'}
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
