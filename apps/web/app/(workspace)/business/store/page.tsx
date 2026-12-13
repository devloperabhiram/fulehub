'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, Store } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type Station = { id: string; name: string };
type StoreProduct = { id: string; stationName: string; skuCode: string; barcode: string | null; name: string; category: string; costPrice: number; unitPrice: number; stockQty: number; reorderLevel: number; expiryDate: string | null };

export default function BusinessStorePage() {
  const [stations, setStations] = useState<Station[]>([]);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ stationId: '', skuCode: '', barcode: '', name: '', category: 'LUBRICANT', costPrice: 280, unitPrice: 360, stockQty: 24, expiryDate: '' });

  async function load() {
    setLoading(true);
    try {
      const [st, pr] = await Promise.all([apiRequest<Station[]>('business/stations'), apiRequest<StoreProduct[]>('business/store')]);
      setStations(st);
      setProducts(pr);
      if (st[0] && !form.stationId) setForm((f) => ({ ...f, stationId: st[0].id }));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load store inventory.');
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
      await apiRequest('business/store/products', { method: 'POST', body: JSON.stringify({ ...form, expiryDate: form.expiryDate || undefined }) });
      setForm({ ...form, skuCode: '', barcode: '', name: '', expiryDate: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add SKU.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="LUBRICANT & GENERAL STORE"
        title="Lubricants, Additives & Store SKUs"
        description="Track digital SKU codes, barcodes, purchase cost vs retail margin, stock alerts, and product expiry dates."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">NEW SKU</div><h2>Add store product</h2></div><Plus size={18} /></div>
          <form onSubmit={addProduct} className="stack-form">
            <Field label="Station"><select value={form.stationId} onChange={(e) => setForm({ ...form, stationId: e.target.value })} required>{stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <div className="form-two-col">
              <Field label="SKU Code"><input value={form.skuCode} onChange={(e) => setForm({ ...form, skuCode: e.target.value })} placeholder="LUB-20W40-1L" required /></Field>
              <Field label="Barcode"><input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} /></Field>
            </div>
            <Field label="Product name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Servo 4T 20W-40 1L" required /></Field>
            <div className="form-two-col">
              <Field label="Cost (₹)"><input type="number" value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: Number(e.target.value) })} /></Field>
              <Field label="Retail Price (₹)"><input type="number" value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: Number(e.target.value) })} /></Field>
            </div>
            <div className="form-two-col">
              <Field label="Stock Qty"><input type="number" value={form.stockQty} onChange={(e) => setForm({ ...form, stockQty: Number(e.target.value) })} /></Field>
              <Field label="Expiry date"><input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} /></Field>
            </div>
            <button className="primary-button" type="submit"><Store size={15} />Add store product</button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">INVENTORY</div><h2>Store catalog ({products.length})</h2></div></div>
          {loading && !products.length ? <LoadingCard label="Loading store inventory" /> : (
            <div className="table-wrap"><table className="data-table"><thead><tr><th>SKU / Name</th><th>Margin</th><th>Stock</th><th>Status</th></tr></thead><tbody>{products.map((p) => <tr key={p.id}><td><strong>{p.name}</strong><span className="table-subline mono">{p.skuCode} · {p.stationName}</span></td><td className="mono">₹{p.unitPrice - p.costPrice}</td><td className="mono">{p.stockQty}</td><td><StatusBadge status={p.stockQty <= p.reorderLevel ? 'warning' : 'healthy'} /></td></tr>)}</tbody></table></div>
          )}
        </section>
      </div>
    </div>
  );
}
