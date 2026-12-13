'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, ShoppingBag } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type Supplier = { id: string; name: string; category: string; gstin: string | null; phone: string | null; rating: number };
type PurchaseOrder = { id: string; poNumber: string; supplierName: string; itemSummary: string; quotedAmount: number; status: string; createdAt: string };

export default function BusinessProcurementPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [supForm, setSupForm] = useState({ name: '', category: 'FUEL_OMC', gstin: '', phone: '' });
  const [poForm, setPoForm] = useState({ supplierId: '', itemSummary: '', quotedAmount: 0, quotationNotes: '' });

  async function load() {
    setLoading(true);
    try {
      const res = await apiRequest<{ suppliers: Supplier[]; orders: PurchaseOrder[] }>('business/procurement');
      setSuppliers(res.suppliers);
      setOrders(res.orders);
      if (res.suppliers[0] && !poForm.supplierId) setPoForm((f) => ({ ...f, supplierId: res.suppliers[0].id }));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load procurement.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function addSupplier(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/procurement/suppliers', { method: 'POST', body: JSON.stringify(supForm) });
      setSupForm({ name: '', category: 'FUEL_OMC', gstin: '', phone: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add supplier.');
    }
  }

  async function createPo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/procurement/orders', { method: 'POST', body: JSON.stringify(poForm) });
      setPoForm({ ...poForm, itemSummary: '', quotedAmount: 0, quotationNotes: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create PO.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPPLIER & PROCUREMENT MANAGEMENT"
        title="Vendors, Quotations & Purchase Orders"
        description="Manage OMC and lubricant suppliers, compare quotations, and queue approval-gated purchase orders."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="dev-two-col">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">VENDOR DIRECTORY</div><h2>Add supplier</h2></div><Plus size={18} /></div>
          <form onSubmit={addSupplier} className="stack-form">
            <Field label="Supplier name"><input value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} placeholder="Indian Oil Depot" required /></Field>
            <div className="form-two-col">
              <Field label="Category"><input value={supForm.category} onChange={(e) => setSupForm({ ...supForm, category: e.target.value })} /></Field>
              <Field label="GSTIN"><input value={supForm.gstin} onChange={(e) => setSupForm({ ...supForm, gstin: e.target.value.toUpperCase() })} /></Field>
            </div>
            <button className="primary-button" type="submit">Add supplier</button>
          </form>
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">PURCHASE ORDER</div><h2>Create PO / quotation</h2></div><ShoppingBag size={18} /></div>
          <form onSubmit={createPo} className="stack-form">
            <Field label="Supplier"><select value={poForm.supplierId} onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })} required>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field label="Item summary"><input value={poForm.itemSummary} onChange={(e) => setPoForm({ ...poForm, itemSummary: e.target.value })} placeholder="12KL HSD Tanker Indent" required /></Field>
            <Field label="Quoted amount (₹)"><input type="number" value={poForm.quotedAmount} onChange={(e) => setPoForm({ ...poForm, quotedAmount: Number(e.target.value) })} required /></Field>
            <button className="primary-button" type="submit">Submit PO for approval</button>
          </form>
        </section>
      </div>

      {loading && !suppliers.length ? <LoadingCard label="Loading procurement" /> : null}

      <div className="dev-two-col">
        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">SUPPLIERS</div><h2>Vendor list ({suppliers.length})</h2></div></div>
          <div className="table-wrap"><table className="data-table"><thead><tr><th>Name</th><th>Category</th><th>GSTIN</th></tr></thead><tbody>{suppliers.map((s) => <tr key={s.id}><td><strong>{s.name}</strong></td><td>{s.category}</td><td className="mono">{s.gstin ?? '—'}</td></tr>)}</tbody></table></div>
        </section>
        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">PURCHASE ORDERS</div><h2>Orders &amp; status ({orders.length})</h2></div></div>
          <div className="table-wrap"><table className="data-table"><thead><tr><th>PO #</th><th>Supplier</th><th>Quoted</th><th>Status</th></tr></thead><tbody>{orders.map((o) => <tr key={o.id}><td className="mono"><strong>{o.poNumber}</strong></td><td>{o.supplierName}</td><td className="mono">₹{o.quotedAmount.toLocaleString('en-IN')}</td><td><StatusBadge status={o.status === 'APPROVED' || o.status === 'PAID' ? 'healthy' : 'warning'} /></td></tr>)}</tbody></table></div>
        </section>
      </div>
    </div>
  );
}
