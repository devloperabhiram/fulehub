'use client';

import { useEffect, useState } from 'react';
import { Plug, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type IntegrationRow = {
  key: string;
  name: string;
  category: string;
  provider: string;
  status: 'CONNECTED' | 'NOT_CONFIGURED' | 'DEGRADED';
  configPublic: Record<string, unknown>;
  hasSecret: boolean;
};

export default function SuperAdminIntegrationsPage() {
  const [items, setItems] = useState<IntegrationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setItems(await apiRequest<IntegrationRow[]>('super-admin/integrations'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load integrations.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function toggleStatus(item: IntegrationRow) {
    const next = item.status === 'CONNECTED' ? 'NOT_CONFIGURED' : 'CONNECTED';
    try {
      await apiRequest(`super-admin/integrations/${item.key}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update integration.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / INTEGRATIONS"
        title="External Services & Gateways"
        description="Manage R-Pay payment gateway, Firebase Authentication & Storage, and SMS/WhatsApp provider status. Secrets remain masked."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !items.length ? <LoadingCard label="Checking platform integrations" /> : null}

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">SERVICE DIRECTORY</div><h2>Configured providers</h2></div><Plug size={18} className="section-title-icon" /></div>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Service</th><th>Category</th><th>Provider</th><th>Credentials</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.key}>
                  <td><strong>{item.name}</strong><span className="table-subline mono">{item.key}</span></td>
                  <td>{item.category}</td>
                  <td>{item.provider}</td>
                  <td className="mono">{item.hasSecret ? '•••••••• (Masked)' : 'Not supplied'}</td>
                  <td><StatusBadge status={item.status === 'CONNECTED' ? 'healthy' : 'not_configured'} /></td>
                  <td><button className="text-action" onClick={() => void toggleStatus(item)}>{item.status === 'CONNECTED' ? 'Mark unconfigured' : 'Mark connected'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="data-note"><ShieldCheck size={15} /><span>API keys and webhook secrets are managed via environment variables and are never rendered in plain text.</span></div>
    </div>
  );
}
