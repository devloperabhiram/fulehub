'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CreditCard, Plus, RefreshCw, Truck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type Station = { id: string; name: string };
type FleetAccount = { id: string; companyName: string; contactName: string | null; phone: string | null; creditLimit: number; outstandingBalance: number; status: string };
type FleetVehicle = { id: string; fleetAccountId: string; companyName: string; vehicleNumber: string; driverName: string | null; fuelPreference: string };
type FleetSlip = { id: string; slipNumber: string; companyName: string; vehicleNumber: string | null; fuelName: string; liters: number; amount: number; status: string };

export default function BusinessFleetPage() {
  const [stations, setStations] = useState<Station[]>([]);
  const [accounts, setAccounts] = useState<FleetAccount[]>([]);
  const [vehicles, setVehicles] = useState<FleetVehicle[]>([]);
  const [slips, setSlips] = useState<FleetSlip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [accForm, setAccForm] = useState({ companyName: '', contactName: '', phone: '', gstin: '', creditLimit: 100000 });
  const [vehForm, setVehForm] = useState({ fleetAccountId: '', vehicleNumber: '', driverName: '', fuelPreference: 'DIESEL' });
  const [slipForm, setSlipForm] = useState({ stationId: '', fleetAccountId: '', vehicleId: '', fuelName: 'Diesel (HSD)', liters: 50, amount: 4600 });

  async function load() {
    setLoading(true);
    try {
      const [st, fl] = await Promise.all([
        apiRequest<Station[]>('business/stations'),
        apiRequest<{ accounts: FleetAccount[]; vehicles: FleetVehicle[]; slips: FleetSlip[] }>('business/fleet'),
      ]);
      setStations(st);
      setAccounts(fl.accounts);
      setVehicles(fl.vehicles);
      setSlips(fl.slips);
      if (st[0] && !slipForm.stationId) setSlipForm((f) => ({ ...f, stationId: st[0].id }));
      if (fl.accounts[0] && !vehForm.fleetAccountId) {
        setVehForm((f) => ({ ...f, fleetAccountId: fl.accounts[0].id }));
        setSlipForm((f) => ({ ...f, fleetAccountId: fl.accounts[0].id }));
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load fleet & credit.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function createAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/fleet/accounts', { method: 'POST', body: JSON.stringify(accForm) });
      setAccForm({ companyName: '', contactName: '', phone: '', gstin: '', creditLimit: 100000 });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create transporter.');
    }
  }

  async function createVehicle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/fleet/vehicles', { method: 'POST', body: JSON.stringify(vehForm) });
      setVehForm({ ...vehForm, vehicleNumber: '', driverName: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add vehicle.');
    }
  }

  async function createSlip(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/fleet/slips', {
        method: 'POST',
        body: JSON.stringify({ ...slipForm, ...(slipForm.vehicleId ? {} : { vehicleId: undefined }) }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to issue credit slip.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="FLEET & CREDIT MANAGEMENT"
        title="Transporters, Vehicles & Digital Credit Slips"
        description="Manage transporter credit accounts, vehicles, drivers, credit limits, and approval-gated digital credit slips."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="dev-three-col">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">TRANSPORTER</div><h2>Add fleet account</h2></div><Plus size={17} /></div>
          <form onSubmit={createAccount} className="stack-form">
            <Field label="Company name"><input value={accForm.companyName} onChange={(e) => setAccForm({ ...accForm, companyName: e.target.value })} required /></Field>
            <div className="form-two-col">
              <Field label="Contact"><input value={accForm.contactName} onChange={(e) => setAccForm({ ...accForm, contactName: e.target.value })} /></Field>
              <Field label="Credit limit (₹)"><input type="number" value={accForm.creditLimit} onChange={(e) => setAccForm({ ...accForm, creditLimit: Number(e.target.value) })} /></Field>
            </div>
            <button className="primary-button" type="submit">Add transporter</button>
          </form>
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">FLEET VEHICLE</div><h2>Register vehicle</h2></div><Truck size={17} /></div>
          <form onSubmit={createVehicle} className="stack-form">
            <Field label="Transporter"><select value={vehForm.fleetAccountId} onChange={(e) => setVehForm({ ...vehForm, fleetAccountId: e.target.value })} required>{accounts.map((a) => <option key={a.id} value={a.id}>{a.companyName}</option>)}</select></Field>
            <div className="form-two-col">
              <Field label="Vehicle number"><input value={vehForm.vehicleNumber} onChange={(e) => setVehForm({ ...vehForm, vehicleNumber: e.target.value })} placeholder="OD-05-TR-4421" required /></Field>
              <Field label="Driver name"><input value={vehForm.driverName} onChange={(e) => setVehForm({ ...vehForm, driverName: e.target.value })} /></Field>
            </div>
            <button className="primary-button" type="submit">Add vehicle</button>
          </form>
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">DIGITAL CREDIT SLIP</div><h2>Issue credit slip</h2></div><CreditCard size={17} /></div>
          <form onSubmit={createSlip} className="stack-form">
            <Field label="Station"><select value={slipForm.stationId} onChange={(e) => setSlipForm({ ...slipForm, stationId: e.target.value })} required>{stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field label="Transporter"><select value={slipForm.fleetAccountId} onChange={(e) => setSlipForm({ ...slipForm, fleetAccountId: e.target.value })} required>{accounts.map((a) => <option key={a.id} value={a.id}>{a.companyName}</option>)}</select></Field>
            <div className="form-two-col">
              <Field label="Liters"><input type="number" step="0.1" value={slipForm.liters} onChange={(e) => setSlipForm({ ...slipForm, liters: Number(e.target.value) })} required /></Field>
              <Field label="Amount (₹)"><input type="number" step="0.01" value={slipForm.amount} onChange={(e) => setSlipForm({ ...slipForm, amount: Number(e.target.value) })} required /></Field>
            </div>
            <button className="primary-button" type="submit">Issue digital slip</button>
          </form>
        </section>
      </div>

      {loading && !accounts.length ? <LoadingCard label="Loading fleet accounts" /> : null}

      <div className="dev-two-col">
        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">TRANSPORTERS</div><h2>Fleet credit limits ({accounts.length})</h2></div></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Company</th><th>Credit Limit</th><th>Outstanding</th><th>Status</th></tr></thead>
              <tbody>{accounts.map((a) => <tr key={a.id}><td><strong>{a.companyName}</strong></td><td className="mono">₹{a.creditLimit.toLocaleString('en-IN')}</td><td className="mono">₹{a.outstandingBalance.toLocaleString('en-IN')}</td><td><StatusBadge status={a.status} /></td></tr>)}</tbody>
            </table>
          </div>
        </section>
        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">CREDIT SLIPS</div><h2>Recent digital slips ({slips.length})</h2></div></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Slip</th><th>Transporter</th><th>Liters / Amount</th><th>Status</th></tr></thead>
              <tbody>{slips.map((s) => <tr key={s.id}><td className="mono"><strong>{s.slipNumber}</strong></td><td>{s.companyName}</td><td className="mono">{s.liters} L · ₹{s.amount}</td><td><StatusBadge status={s.status === 'APPROVED' || s.status === 'SETTLED' ? 'healthy' : 'warning'} /></td></tr>)}</tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
