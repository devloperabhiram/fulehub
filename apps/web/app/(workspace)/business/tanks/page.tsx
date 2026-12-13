'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Droplets, Plus, RefreshCw, Truck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type Station = { id: string; name: string };
type FuelProduct = { id: string; name: string; stationName: string };
type Tank = { id: string; stationName: string; tankCode: string; name: string; fuelName: string; capacityLiters: number; bookStockLiters: number; reorderLevelLiters: number; status: string };
type Dip = { id: string; tankCode: string; tankName: string; dipMm: number | null; physicalLiters: number; bookLitersSnapshot: number; varianceLiters: number; densityKgM3: number | null; temperatureC: number | null; recordedAt: string };
type Delivery = { id: string; tankCode: string; invoiceNumber: string; vehicleNumber: string | null; quantityLiters: number; invoiceAmount: number; deliveredAt: string };

export default function BusinessTanksPage() {
  const [stations, setStations] = useState<Station[]>([]);
  const [products, setProducts] = useState<FuelProduct[]>([]);
  const [tanks, setTanks] = useState<Tank[]>([]);
  const [dips, setDips] = useState<Dip[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [tankForm, setTankForm] = useState({ stationId: '', fuelProductId: '', tankCode: 'T1-MS', name: 'Underground Petrol Tank 1', capacityLiters: 20000, openingStockLiters: 12000, reorderLevelLiters: 3000 });
  const [dipForm, setDipForm] = useState({ tankId: '', dipMm: 1420, physicalLiters: 11950, densityKgM3: 745, temperatureC: 27, notes: '' });
  const [delForm, setDelForm] = useState({ tankId: '', invoiceNumber: '', vehicleNumber: '', quantityLiters: 12000, densityKgM3: 745, temperatureC: 26, invoiceAmount: 1100000 });

  async function load() {
    setLoading(true);
    try {
      const [st, fuel, tData] = await Promise.all([
        apiRequest<Station[]>('business/stations'),
        apiRequest<{ products: FuelProduct[] }>('business/fuel'),
        apiRequest<{ tanks: Tank[]; dips: Dip[]; deliveries: Delivery[] }>('business/tanks'),
      ]);
      setStations(st);
      setProducts(fuel.products);
      setTanks(tData.tanks);
      setDips(tData.dips);
      setDeliveries(tData.deliveries);
      if (st[0] && !tankForm.stationId) setTankForm((f) => ({ ...f, stationId: st[0].id }));
      if (fuel.products[0] && !tankForm.fuelProductId) setTankForm((f) => ({ ...f, fuelProductId: fuel.products[0].id }));
      if (tData.tanks[0] && !dipForm.tankId) {
        setDipForm((f) => ({ ...f, tankId: tData.tanks[0].id }));
        setDelForm((f) => ({ ...f, tankId: tData.tanks[0].id }));
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load tanks & inventory.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function createTank(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/tanks', { method: 'POST', body: JSON.stringify(tankForm) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create tank.');
    }
  }

  async function recordDip(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/tanks/dips', { method: 'POST', body: JSON.stringify(dipForm) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save dip entry.');
    }
  }

  async function recordDelivery(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/tanks/deliveries', { method: 'POST', body: JSON.stringify(delForm) });
      setDelForm({ ...delForm, invoiceNumber: '', vehicleNumber: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save tanker delivery.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="TANK & INVENTORY MANAGEMENT · ZERO HARDWARE SENSORS"
        title="Digital Tanks, Manual Dip & Tanker Deliveries"
        description="Manage tank book stock, manual physical dip readings with density & temperature, tanker unloading invoices, and stock reconciliation."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />

      {error ? <ErrorCard message={error} /> : null}

      <div className="dev-three-col">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">NEW DIGITAL TANK</div><h2>Add tank</h2></div><Plus size={17} /></div>
          <form onSubmit={createTank} className="stack-form">
            <Field label="Station"><select value={tankForm.stationId} onChange={(e) => setTankForm({ ...tankForm, stationId: e.target.value })} required>{stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field label="Fuel product"><select value={tankForm.fuelProductId} onChange={(e) => setTankForm({ ...tankForm, fuelProductId: e.target.value })} required>{products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.stationName})</option>)}</select></Field>
            <div className="form-two-col">
              <Field label="Tank code"><input value={tankForm.tankCode} onChange={(e) => setTankForm({ ...tankForm, tankCode: e.target.value })} required /></Field>
              <Field label="Capacity (L)"><input type="number" value={tankForm.capacityLiters} onChange={(e) => setTankForm({ ...tankForm, capacityLiters: Number(e.target.value) })} required /></Field>
            </div>
            <Field label="Tank name"><input value={tankForm.name} onChange={(e) => setTankForm({ ...tankForm, name: e.target.value })} required /></Field>
            <Field label="Opening stock (L)"><input type="number" value={tankForm.openingStockLiters} onChange={(e) => setTankForm({ ...tankForm, openingStockLiters: Number(e.target.value) })} /></Field>
            <button className="primary-button" type="submit">Create digital tank</button>
          </form>
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">MANUAL PHYSICAL DIP</div><h2>Record dip &amp; density</h2></div><Droplets size={17} /></div>
          <form onSubmit={recordDip} className="stack-form">
            <Field label="Tank"><select value={dipForm.tankId} onChange={(e) => setDipForm({ ...dipForm, tankId: e.target.value })} required>{tanks.map((t) => <option key={t.id} value={t.id}>{t.tankCode} — {t.name}</option>)}</select></Field>
            <div className="form-two-col">
              <Field label="Dip (mm)"><input type="number" step="0.1" value={dipForm.dipMm} onChange={(e) => setDipForm({ ...dipForm, dipMm: Number(e.target.value) })} /></Field>
              <Field label="Physical liters"><input type="number" step="0.1" value={dipForm.physicalLiters} onChange={(e) => setDipForm({ ...dipForm, physicalLiters: Number(e.target.value) })} required /></Field>
            </div>
            <div className="form-two-col">
              <Field label="Density (kg/m³)"><input type="number" step="0.1" value={dipForm.densityKgM3} onChange={(e) => setDipForm({ ...dipForm, densityKgM3: Number(e.target.value) })} /></Field>
              <Field label="Temp (°C)"><input type="number" step="0.1" value={dipForm.temperatureC} onChange={(e) => setDipForm({ ...dipForm, temperatureC: Number(e.target.value) })} /></Field>
            </div>
            <button className="primary-button" type="submit">Record dip &amp; reconcile</button>
          </form>
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">TANKER UNLOADING</div><h2>Record delivery invoice</h2></div><Truck size={17} /></div>
          <form onSubmit={recordDelivery} className="stack-form">
            <Field label="Target tank"><select value={delForm.tankId} onChange={(e) => setDelForm({ ...delForm, tankId: e.target.value })} required>{tanks.map((t) => <option key={t.id} value={t.id}>{t.tankCode} — {t.name}</option>)}</select></Field>
            <div className="form-two-col">
              <Field label="Invoice no"><input value={delForm.invoiceNumber} onChange={(e) => setDelForm({ ...delForm, invoiceNumber: e.target.value })} placeholder="INV-IOCL-889" required /></Field>
              <Field label="Tanker vehicle"><input value={delForm.vehicleNumber} onChange={(e) => setDelForm({ ...delForm, vehicleNumber: e.target.value })} placeholder="OD-02-AB-1234" /></Field>
            </div>
            <div className="form-two-col">
              <Field label="Quantity (L)"><input type="number" value={delForm.quantityLiters} onChange={(e) => setDelForm({ ...delForm, quantityLiters: Number(e.target.value) })} required /></Field>
              <Field label="Invoice ₹"><input type="number" value={delForm.invoiceAmount} onChange={(e) => setDelForm({ ...delForm, invoiceAmount: Number(e.target.value) })} /></Field>
            </div>
            <button className="primary-button" type="submit">Record tanker delivery</button>
          </form>
        </section>
      </div>

      {loading && !tanks.length ? <LoadingCard label="Loading digital tank registry" /> : null}

      <div className="dev-two-col">
        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">TANK STOCK</div><h2>Book stock levels ({tanks.length})</h2></div></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Tank</th><th>Fuel</th><th>Book / Capacity</th><th>Status</th></tr></thead>
              <tbody>
                {tanks.map((t) => (
                  <tr key={t.id}>
                    <td><strong>{t.name}</strong><span className="table-subline mono">{t.tankCode} · {t.stationName}</span></td>
                    <td>{t.fuelName}</td>
                    <td className="mono">{t.bookStockLiters.toLocaleString()} / {t.capacityLiters.toLocaleString()} L</td>
                    <td><StatusBadge status={t.bookStockLiters <= t.reorderLevelLiters ? 'warning' : 'healthy'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">RECONCILIATION</div><h2>Dip variance history</h2></div></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Tank</th><th>Physical vs Book</th><th>Variance</th><th>Density / Temp</th></tr></thead>
              <tbody>
                {dips.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.tankCode}</strong><span className="table-subline mono">{new Date(d.recordedAt).toLocaleString()}</span></td>
                    <td className="mono">{d.physicalLiters} L vs {d.bookLitersSnapshot} L</td>
                    <td><StatusBadge status={Math.abs(d.varianceLiters) >= 100 ? 'warning' : 'healthy'} /> <span className="mono">{d.varianceLiters} L</span></td>
                    <td className="mono">{d.densityKgM3 ?? '—'} kg/m³ · {d.temperatureC ?? '—'}°C</td>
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
