'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, UserCheck, XCircle } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type ApprovalRow = {
  id: string;
  approvalType: string;
  targetEntity: string;
  title: string;
  amount: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  decisionNotes: string | null;
  createdAt: string;
};

export default function BusinessApprovalsPage() {
  const [items, setItems] = useState<ApprovalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setItems(await apiRequest<ApprovalRow[]>('business/approvals'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load approval queue.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function decide(id: string, status: 'APPROVED' | 'REJECTED') {
    setError('');
    try {
      await apiRequest(`business/approvals/${id}/decide`, { method: 'POST', body: JSON.stringify({ status }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record approval decision.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="MULTI-LEVEL APPROVAL ENGINE"
        title="Pending Business Approvals"
        description="Authorise shift settlements, fleet credit slips, purchase orders, financial reversals, and AI-proposed entries."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !items.length ? <LoadingCard label="Loading approval queue" /> : null}

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">APPROVAL QUEUE</div><h2>Requests ({items.length})</h2></div><UserCheck size={18} /></div>
        {items.length === 0 ? <div className="inline-empty">No approval items queued yet.</div> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Request</th><th>Type</th><th>Amount</th><th>Status</th><th>Decision</th></tr></thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td><strong>{item.title}</strong><span className="table-subline mono">{new Date(item.createdAt).toLocaleString()}</span></td>
                    <td><StatusBadge status={item.approvalType} /></td>
                    <td className="mono">₹{item.amount.toLocaleString('en-IN')}</td>
                    <td><StatusBadge status={item.status === 'APPROVED' ? 'healthy' : item.status === 'REJECTED' ? 'unavailable' : 'warning'} /></td>
                    <td>
                      {item.status === 'PENDING' ? (
                        <div className="table-actions">
                          <button className="text-action" onClick={() => void decide(item.id, 'APPROVED')}><CheckCircle2 size={13} /> Approve</button>
                          <button className="text-action" onClick={() => void decide(item.id, 'REJECTED')}><XCircle size={13} /> Reject</button>
                        </div>
                      ) : item.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
