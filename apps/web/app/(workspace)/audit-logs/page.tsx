'use client';

import { useCallback, useEffect, useState } from 'react';
import { History, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';
import { ExportCsvButton } from '@/components/enterprise-ui';

type AuditEntry = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  actorEmail: string | null;
  actorName: string | null;
  actorRole: string | null;
};

export default function AuditLogsPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionFilter, setActionFilter] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = actionFilter.trim() ? `?action=${encodeURIComponent(actionFilter.trim())}` : '';
      const rows = await apiRequest<AuditEntry[]>(`audit-logs${query}`);
      setEntries(rows);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [actionFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SECURITY & GOVERNANCE / AUDIT TRAIL"
        title="Platform audit trail"
        description="Immutable audit records for organisation, station, administrator, authentication and storage events."
        action={
          <div className="heading-actions">
            <input
              className="compact-search-input"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              placeholder="Filter action e.g. ADMIN_CREATED"
            />
            <ExportCsvButton filename="fuelverse-audit-logs.csv" rows={entries} />
            <button className="secondary-button" onClick={() => void load()} disabled={loading}>
              <RefreshCw size={15} />Refresh
            </button>
          </div>
        }
      />

      {error ? <ErrorCard message={error} /> : null}

      <section className="glass-card content-card table-panel">
        <div className="section-title-row">
          <div><div className="eyebrow">RECENT EVENTS</div><h2>Audit log entries</h2><p>Showing up to 50 recent records from PostgreSQL.</p></div>
          <History size={19} className="section-title-icon" />
        </div>
        {loading ? (
          <LoadingCard label="Loading audit records" />
        ) : entries.length === 0 ? (
          <div className="inline-empty">No matching audit records found.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Timestamp</th><th>Action</th><th>Actor</th><th>Entity</th><th>Details</th></tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td>{new Date(entry.createdAt).toLocaleString()}</td>
                    <td><StatusBadge status={entry.action} /></td>
                    <td><strong>{entry.actorName ?? 'System'}</strong><span className="table-subline">{entry.actorEmail ?? entry.actorRole ?? 'Automated'}</span></td>
                    <td>{entry.entityType}{entry.entityId ? ` · ${entry.entityId.slice(0, 8)}…` : ''}</td>
                    <td><code className="audit-meta">{JSON.stringify(entry.metadata)}</code></td>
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
