'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, FileSpreadsheet, Plus, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type DocRow = { id: string; title: string; category: string; fileName: string; expiryDate: string | null; version: number; humanVerified: boolean; createdAt: string };

export default function BusinessDocumentsPage() {
  const [docs, setDocs] = useState<DocRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [docForm, setDocForm] = useState({ title: '', category: 'INVOICE' as 'INVOICE' | 'LICENCE' | 'BANK_STATEMENT' | 'CALIBRATION' | 'EVIDENCE' | 'REPORT', fileName: '', expiryDate: '' });
  const [csvText, setCsvText] = useState('channel,txn_ref,amount,narration\nUPI,UTR998811,4500,Morning pump UPI settlement');

  async function load() {
    setLoading(true);
    try {
      setDocs(await apiRequest<DocRow[]>('business/documents'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load documents.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function createDoc(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/documents', {
        method: 'POST',
        body: JSON.stringify({ ...docForm, expiryDate: docForm.expiryDate || undefined }),
      });
      setDocForm({ title: '', category: 'INVOICE', fileName: '', expiryDate: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register document.');
    }
  }

  async function verifyDoc(id: string) {
    try {
      await apiRequest(`business/documents/${id}/verify`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    }
  }

  async function importCsv(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ imported: number }>('business/import/csv', {
        method: 'POST',
        body: JSON.stringify({ target: 'BANK_STATEMENTS', csvText }),
      });
      setNotice(`Imported ${res.imported} statement row(s) into Bank/UPI reconciliation.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV import failed.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="DOCUMENT INTELLIGENCE, EVIDENCE LOCKER & CSV IMPORT STUDIO"
        title="Digital Evidence Locker & Data Import Studio"
        description="Register invoices, calibration certificates, licences, and evidence with human verification, and import Bank/UPI CSV statements directly."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {notice ? <div className="data-note"><CheckCircle2 size={15} /><span>{notice}</span></div> : null}

      <div className="dev-two-col">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">DIGITAL EVIDENCE LOCKER</div><h2>Register document</h2></div><Plus size={18} /></div>
          <form onSubmit={createDoc} className="stack-form">
            <Field label="Document title"><input value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} placeholder="IOCL Tanker Invoice #882" required /></Field>
            <div className="form-two-col">
              <Field label="Category"><select value={docForm.category} onChange={(e) => setDocForm({ ...docForm, category: e.target.value as typeof docForm.category })}><option value="INVOICE">INVOICE</option><option value="LICENCE">LICENCE</option><option value="BANK_STATEMENT">BANK_STATEMENT</option><option value="CALIBRATION">CALIBRATION</option><option value="EVIDENCE">EVIDENCE</option><option value="REPORT">REPORT</option></select></Field>
              <Field label="Expiry date (optional)"><input type="date" value={docForm.expiryDate} onChange={(e) => setDocForm({ ...docForm, expiryDate: e.target.value })} /></Field>
            </div>
            <Field label="File name / Reference"><input value={docForm.fileName} onChange={(e) => setDocForm({ ...docForm, fileName: e.target.value })} placeholder="invoice-882.pdf" required /></Field>
            <button className="primary-button" type="submit">Add to Evidence Locker</button>
          </form>
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">CSV / EXCEL IMPORT STUDIO</div><h2>Import Bank / UPI Statement CSV</h2></div><FileSpreadsheet size={18} /></div>
          <form onSubmit={importCsv} className="stack-form">
            <Field label="CSV content (channel,txn_ref,amount,narration)"><textarea rows={5} className="mono" value={csvText} onChange={(e) => setCsvText(e.target.value)} required /></Field>
            <button className="primary-button" type="submit">Import CSV rows</button>
          </form>
        </section>
      </div>

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">DOCUMENT REGISTRY</div><h2>Evidence &amp; verification ({docs.length})</h2></div></div>
        {loading && !docs.length ? <LoadingCard label="Loading documents" /> : (
          <div className="table-wrap"><table className="data-table"><thead><tr><th>Document</th><th>Category</th><th>Expiry</th><th>Verified</th><th>Action</th></tr></thead><tbody>{docs.map((d) => <tr key={d.id}><td><strong>{d.title}</strong><span className="table-subline mono">{d.fileName} · v{d.version}</span></td><td>{d.category}</td><td className="mono">{d.expiryDate ?? '—'}</td><td><StatusBadge status={d.humanVerified ? 'healthy' : 'warning'} /></td><td>{!d.humanVerified ? <button className="text-action" onClick={() => void verifyDoc(d.id)}>Mark verified</button> : 'Verified'}</td></tr>)}</tbody></table></div>
        )}
      </section>
    </div>
  );
}
