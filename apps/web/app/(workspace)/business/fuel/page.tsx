'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CloudOff, Fuel, Plus, RefreshCw, UploadCloud } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { enqueueOfflineRecord, listOfflineRecords, removeOfflineRecord, type OfflineOutboxRecord } from '@/lib/offline-outbox';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type Station = { id: string; name: string; code: string };
type FuelProduct = { id: string; stationId: string; stationName: string; code: string; name: string; category: string; currentPrice: number; gstRatePct: number };
type Nozzle = { id: string; stationId: string; stationName: string; fuelName: string; unitPrice: number; dispenserCode: string; nozzleCode: string; currentTotalizer: number };
type Reading = { id: string; stationName: string; dispenserCode: string; nozzleCode: string; fuelName: string; openingReading: number; closingReading: number; testLiters: number; netSoldLiters: number; grossAmount: number; entrySource: string; recordedAt: string };

export default function BusinessFuelPage() {
  const [stations, setStations] = useState<Station[]>([]);
  const [products, setProducts] = useState<FuelProduct[]>([]);
  const [nozzles, setNozzles] = useState<Nozzle[]>([]);
  const [readings, setReadings] = useState<Reading[]>([]);
  const [outbox, setOutbox] = useState<OfflineOutboxRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [prodForm, setProdForm] = useState({ stationId: '', code: 'MS', name: 'Petrol (MS)', category: 'PETROL', currentPrice: 104.5, gstRatePct: 0 });
  const [nozzleForm, setNozzleForm] = useState({ stationId: '', fuelProductId: '', dispenserCode: 'DU-01', nozzleCode: 'N1', initialTotalizer: 0 });
  const [readForm, setReadForm] = useState({ nozzleId: '', openingReading: 0, closingReading: 0, testLiters: 0, selfUseLiters: 0 });

  async function load() {
    setLoading(true);
    try {
      const [st, fuel, queued] = await Promise.all([
        apiRequest<Station[]>('business/stations'),
        apiRequest<{ products: FuelProduct[]; nozzles: Nozzle[]; readings: Reading[] }>('business/fuel'),
        listOfflineRecords(),
      ]);
      setStations(st);
      setProducts(fuel.products);
      setNozzles(fuel.nozzles);
      setReadings(fuel.readings);
      setOutbox(queued);
      if (st[0] && !prodForm.stationId) {
        setProdForm((f) => ({ ...f, stationId: st[0].id }));
        setNozzleForm((f) => ({ ...f, stationId: st[0].id }));
      }
      if (fuel.products[0] && !nozzleForm.fuelProductId) {
        setNozzleForm((f) => ({ ...f, fuelProductId: fuel.products[0].id }));
      }
      if (fuel.nozzles[0] && !readForm.nozzleId) {
        setReadForm((f) => ({ ...f, nozzleId: fuel.nozzles[0].id, openingReading: fuel.nozzles[0].currentTotalizer }));
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load fuel operations.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function addProduct(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/fuel/products', { method: 'POST', body: JSON.stringify(prodForm) });
      setNotice('Fuel product added.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add fuel product.');
    }
  }

  async function updatePrice(id: string, current: number) {
    const input = window.prompt('Enter updated fuel rate (₹/L):', String(current));
    if (!input) return;
    const newPrice = Number(input);
    if (!Number.isFinite(newPrice) || newPrice < 0) return;
    try {
      await apiRequest(`business/fuel/products/${id}/price`, { method: 'PATCH', body: JSON.stringify({ newPrice }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update price.');
    }
  }

  async function addNozzle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/fuel/nozzles', { method: 'POST', body: JSON.stringify(nozzleForm) });
      setNotice('Dispenser & nozzle registered.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register nozzle.');
    }
  }

  async function submitReading(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('business/fuel/readings', { method: 'POST', body: JSON.stringify(readForm) });
      setNotice('Manual nozzle reading saved and book stock updated.');
      await load();
    } catch {
      // Queue in IndexedDB when offline or API unreachable
      await enqueueOfflineRecord('business/fuel/readings', readForm);
      setOutbox(await listOfflineRecords());
      setNotice('Offline/Network fallback: Reading safely queued in local IndexedDB outbox for sync.');
    }
  }

  async function syncOutbox() {
    setError('');
    for (const item of outbox) {
      try {
        await apiRequest(item.endpoint, { method: 'POST', body: JSON.stringify(item.payload) });
        await removeOfflineRecord(item.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Sync paused on item.');
        break;
      }
    }
    await load();
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="FUEL OPERATIONS · MANUAL DIGITAL RECORDS"
        title="Fuel Products, Dispensers & Nozzle Readings"
        description="Configure petrol/diesel/CNG rates, register digital dispensers & nozzles, and record manual opening/closing totalizer readings (with IndexedDB offline queue)."
        action={
          <div className="heading-actions">
            {outbox.length > 0 ? (
              <button className="primary-button" onClick={() => void syncOutbox()}>
                <UploadCloud size={15} />
                Sync Offline Outbox ({outbox.length})
              </button>
            ) : null}
            <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>
          </div>
        }
      />

      {error ? <ErrorCard message={error} /> : null}
      {notice ? <div className="data-note"><Fuel size={15} /><span>{notice}</span></div> : null}
      {outbox.length > 0 ? (
        <div className="data-note"><CloudOff size={15} /><span>{outbox.length} reading(s) cached locally in IndexedDB waiting to sync.</span></div>
      ) : null}

      <div className="dev-three-col">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">1. FUEL PRODUCT</div><h2>Add fuel grade</h2></div><Plus size={17} /></div>
          <form onSubmit={addProduct} className="stack-form">
            <Field label="Station">
              <select value={prodForm.stationId} onChange={(e) => setProdForm({ ...prodForm, stationId: e.target.value })} required>
                {stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <div className="form-two-col">
              <Field label="Code"><input value={prodForm.code} onChange={(e) => setProdForm({ ...prodForm, code: e.target.value.toUpperCase() })} required /></Field>
              <Field label="Price (₹/L)"><input type="number" step="0.01" value={prodForm.currentPrice} onChange={(e) => setProdForm({ ...prodForm, currentPrice: Number(e.target.value) })} required /></Field>
            </div>
            <Field label="Fuel name"><input value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} required /></Field>
            <button className="primary-button" type="submit">Add fuel product</button>
          </form>
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">2. DISPENSER / NOZZLE</div><h2>Register nozzle</h2></div><Plus size={17} /></div>
          <form onSubmit={addNozzle} className="stack-form">
            <Field label="Station">
              <select value={nozzleForm.stationId} onChange={(e) => setNozzleForm({ ...nozzleForm, stationId: e.target.value })} required>
                {stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Fuel product">
              <select value={nozzleForm.fuelProductId} onChange={(e) => setNozzleForm({ ...nozzleForm, fuelProductId: e.target.value })} required>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.stationName})</option>)}
              </select>
            </Field>
            <div className="form-two-col">
              <Field label="Dispenser"><input value={nozzleForm.dispenserCode} onChange={(e) => setNozzleForm({ ...nozzleForm, dispenserCode: e.target.value })} required /></Field>
              <Field label="Nozzle"><input value={nozzleForm.nozzleCode} onChange={(e) => setNozzleForm({ ...nozzleForm, nozzleCode: e.target.value })} required /></Field>
            </div>
            <Field label="Initial totalizer"><input type="number" step="0.001" value={nozzleForm.initialTotalizer} onChange={(e) => setNozzleForm({ ...nozzleForm, initialTotalizer: Number(e.target.value) })} /></Field>
            <button className="primary-button" type="submit">Register nozzle</button>
          </form>
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">3. MANUAL READING</div><h2>Record totalizer</h2></div><Fuel size={17} /></div>
          <form onSubmit={submitReading} className="stack-form">
            <Field label="Nozzle">
              <select
                value={readForm.nozzleId}
                onChange={(e) => {
                  const n = nozzles.find((item) => item.id === e.target.value);
                  setReadForm({ ...readForm, nozzleId: e.target.value, openingReading: n?.currentTotalizer ?? 0 });
                }}
                required
              >
                {nozzles.map((n) => <option key={n.id} value={n.id}>{n.stationName} · {n.dispenserCode}/{n.nozzleCode} ({n.fuelName})</option>)}
              </select>
            </Field>
            <div className="form-two-col">
              <Field label="Opening"><input type="number" step="0.001" value={readForm.openingReading} onChange={(e) => setReadForm({ ...readForm, openingReading: Number(e.target.value) })} required /></Field>
              <Field label="Closing"><input type="number" step="0.001" value={readForm.closingReading} onChange={(e) => setReadForm({ ...readForm, closingReading: Number(e.target.value) })} required /></Field>
            </div>
            <div className="form-two-col">
              <Field label="Test liters"><input type="number" step="0.001" value={readForm.testLiters} onChange={(e) => setReadForm({ ...readForm, testLiters: Number(e.target.value) })} /></Field>
              <Field label="Self-use liters"><input type="number" step="0.001" value={readForm.selfUseLiters} onChange={(e) => setReadForm({ ...readForm, selfUseLiters: Number(e.target.value) })} /></Field>
            </div>
            <button className="primary-button" type="submit">Save reading</button>
          </form>
        </section>
      </div>

      {loading && !products.length ? <LoadingCard label="Loading fuel registry" /> : null}

      <div className="dev-two-col">
        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">PRICE BOARD</div><h2>Fuel products ({products.length})</h2></div></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Fuel</th><th>Station</th><th>Rate (₹/L)</th><th>Action</th></tr></thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.name}</strong><span className="table-subline mono">{p.code} · {p.category}</span></td>
                    <td>{p.stationName}</td>
                    <td className="mono">₹{p.currentPrice}</td>
                    <td><button className="text-action" onClick={() => void updatePrice(p.id, p.currentPrice)}>Update rate</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">NOZZLE SALES LOG</div><h2>Recent manual readings</h2></div></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Nozzle</th><th>Net Liters</th><th>Amount</th><th>Source</th></tr></thead>
              <tbody>
                {readings.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.dispenserCode}/{r.nozzleCode} ({r.fuelName})</strong><span className="table-subline mono">{r.openingReading} → {r.closingReading}</span></td>
                    <td className="mono">{r.netSoldLiters} L</td>
                    <td className="mono">₹{r.grossAmount.toLocaleString('en-IN')}</td>
                    <td><StatusBadge status={r.entrySource} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
