'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, Wrench } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type Station = { id: string; name: string };
type MaintRow = { id: string; stationName: string; equipmentName: string; recordType: string; dueDate: string | null; expiryDate: string | null; costAmount: number; status: string; notes: string | null };

export default function BusinessMaintenancePage() {
  const [stations, setStations] = useState<Station[]>([]);
  const [records, setRecords] = useState<MaintRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ stationId: '', equipmentName: '', recordType: 'SAFETY_CHECKLIST' as 'SCHEDULE' | 'SERVICE' | 'REPAIR' | 'SAFETY_CHECKLIST' | 'INCIDENT' | 'LICENCE', dueDate: '', expiryDate: '', costAmount: 0, notes: '' });

  async function load() {
    setLoading(true);
    try {
      const [st, m] = await Promise.all([apiRequest<Station[]>('business/stations'), apiRequest<MaintRow[]>('business/maintenance')]);
      setStations(st);
      setRecords(m);
      if (st[0] && !form.stationId) setForm((f) => ({ ...f, stationId: st[0].id }));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load maintenance records.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function addRecord(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/maintenance', {
        method: 'POST',
        body: JSON.stringify({ ...form, dueDate: form.dueDate || undefined, expiryDate: form.expiryDate || undefined }),
      });
      setForm({ ...form, equipmentName: '', notes: '', costAmount: 0 });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add maintenance record.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="MAINTENANCE, SAFETY & COMPLIANCE · MANUAL RECORDS ONLY"
        title="Equipment, Safety Checklists & Licence Calendar"
        description="Manually maintain equipment service schedules, repair costs, safety inspection checklists, and PESO/explosive licence expiry reminders (zero sensor hardware)."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">ADD RECORD</div><h2>Log maintenance / checklist / licence</h2></div><Plus size={18} /></div>
          <form onSubmit={addRecord} className="stack-form">
            <Field label="Station"><select value={form.stationId} onChange={(e) => setForm({ ...form, stationId: e.target.value })} required>{stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field label="Equipment / Licence name"><input value={form.equipmentName} onChange={(e) => setForm({ ...form, equipmentName: e.target.value })} placeholder="Fire Extinguisher Bank / PESO Licence" required /></Field>
            <Field label="Record type">
              <select value={form.recordType} onChange={(e) => setForm({ ...form, recordType: e.target.value as typeof form.recordType })}>
                <option value="SAFETY_CHECKLIST">Safety Checklist</option>
                <option value="SCHEDULE">Maintenance Schedule</option>
                <option value="SERVICE">Service History</option>
                <option value="REPAIR">Repair Expense</option>
                <option value="LICENCE">Licence / Compliance</option>
                <option value="INCIDENT">Safety Incident</option>
              </select>
            </Field>
            <div className="form-two-col">
              <Field label="Due date"><input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
              <Field label="Expiry date"><input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} /></Field>
            </div>
            <Field label="Cost (₹)"><input type="number" value={form.costAmount} onChange={(e) => setForm({ ...form, costAmount: Number(e.target.value) })} /></Field>
            <Field label="Notes"><textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
            <button className="primary-button" type="submit"><Wrench size={15} />Save record</button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">COMPLIANCE LOG</div><h2>Schedules, checklists &amp; licences ({records.length})</h2></div></div>
          {loading && !records.length ? <LoadingCard label="Loading maintenance logs" /> : (
            <div className="table-wrap"><table className="data-table"><thead><tr><th>Item</th><th>Type</th><th>Due / Expiry</th><th>Status</th></tr></thead><tbody>{records.map((r) => <tr key={r.id}><td><strong>{r.equipmentName}</strong><span className="table-subline">{r.stationName}</span></td><td><StatusBadge status={r.recordType} /></td><td className="mono">{r.expiryDate || r.dueDate || '—'}</td><td><StatusBadge status={r.status} /></td></tr>)}</tbody></table></div>
          )}
        </section>
      </div>
    </div>
  );
}
