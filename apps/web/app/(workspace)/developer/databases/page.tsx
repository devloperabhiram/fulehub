'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Database, Flame, Play, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type DatabaseOverview = {
  postgresql: {
    summary: { dbName: string; sizePretty: string };
    connections: Array<{ state: string; count: number }>;
    tables: Array<{ tableName: string; rowCount: number; totalSize: string; seqScans: number; idxScans: number }>;
    columns: Array<{ tableName: string; columnName: string; dataType: string; isNullable: string }>;
    indexes: Array<{ tableName: string; indexName: string; indexSize: string; scans: number }>;
    migrations: Array<{ version: string; appliedAt: string }>;
  };
  firebase: {
    status: { configured: boolean; projectId: string | null; firestoreDatabaseId: string; databaseURL: string | null };
    probes: Array<{ key: string; label: string; status: string; latencyMs?: number; detail: string }>;
    directory: { configured: boolean; userCount: number; collectionsCount: number };
  };
};

type DatabaseIntel = {
  healthStats: { deadlocks: number; tempBytes: string; cacheHitRatio: number };
  locks: Array<{ mode: string; granted: boolean; count: number }>;
  indexRecommendations: Array<{ tableName: string; seqScans: number; idxScans: number; recommendation: string }>;
  readOnlyGuarantee: string;
};

export default function DeveloperDatabasesPage() {
  const [data, setData] = useState<DatabaseOverview | null>(null);
  const [intel, setIntel] = useState<DatabaseIntel | null>(null);
  const [tab, setTab] = useState<'tables' | 'schema' | 'indexes' | 'migrations' | 'intelligence' | 'analyzer'>('tables');
  const [sql, setSql] = useState('SELECT table_name, table_type FROM information_schema.tables WHERE table_schema = \'public\' ORDER BY table_name');
  const [explain, setExplain] = useState(false);
  const [queryResult, setQueryResult] = useState<{ durationMs: number; rowCount: number; rows: unknown[] } | null>(null);
  const [integrityResult, setIntegrityResult] = useState<Array<{ check: string; issues: number }> | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [dbRes, intelRes] = await Promise.all([
        apiRequest<DatabaseOverview>('developer/databases'),
        apiRequest<DatabaseIntel>('developer/databases/intelligence').catch(() => null),
      ]);
      setData(dbRes);
      if (intelRes) setIntel(intelRes);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load database diagnostics.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function runQuery(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      setQueryResult(await apiRequest('developer/databases/query-analyze', { method: 'POST', body: JSON.stringify({ sql, explain }) }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Query rejected.');
    }
  }

  async function runIntegrity() {
    setError('');
    try {
      const res = await apiRequest<{ checks: Array<{ check: string; issues: number }> }>('developer/databases/integrity-check', { method: 'POST' });
      setIntegrityResult(res.checks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Integrity check failed.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="ENGINEERING / DATABASE MANAGEMENT"
        title="PostgreSQL & Firebase Diagnostics"
        description="Inspect schema tables, indexes, connection pools, migrations, Firebase services, and run read-only SQL analysis."
        action={
          <div className="heading-actions">
            <button className="secondary-button" onClick={() => void runIntegrity()}><ShieldCheck size={15} />Integrity check</button>
            <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>
          </div>
        }
      />
      {error ? <ErrorCard message={error} /> : null}
      {integrityResult ? (
        <section className="glass-card content-card">
          <div className="eyebrow">DATA INTEGRITY CHECK RESULTS</div>
          <div className="snapshot-list" style={{ marginTop: 8 }}>
            {integrityResult.map((c) => (
              <div key={c.check}>
                <span>{c.check}</span>
                <StatusBadge status={c.issues === 0 ? 'healthy' : 'unavailable'} />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {loading && !data ? <LoadingCard label="Inspecting PostgreSQL & Firebase metadata" /> : null}
      {data ? (
        <>
          <div className="content-grid two-columns">
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">POSTGRESQL CLUSTER</div><h2>{data.postgresql.summary.dbName}</h2><p>Database footprint: <strong className="mono">{data.postgresql.summary.sizePretty}</strong></p></div><Database size={18} className="section-title-icon" /></div>
              <div className="snapshot-list">
                {data.postgresql.connections.map((c) => (
                  <div key={c.state}><span>Pool state ({c.state})</span><strong className="mono">{c.count}</strong></div>
                ))}
              </div>
            </section>
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">FIREBASE BACKEND</div><h2>{data.firebase.status.projectId ?? 'Not configured'}</h2><p>Auth directory users: <strong className="mono">{data.firebase.directory.userCount}</strong> · Firestore collections: <strong className="mono">{data.firebase.directory.collectionsCount}</strong></p></div><Flame size={18} className="section-title-icon" /></div>
              <div className="snapshot-list">
                {data.firebase.probes.map((p) => (
                  <div key={p.key}><span>{p.label}</span><StatusBadge status={p.status} /></div>
                ))}
              </div>
            </section>
          </div>

          <div className="tab-strip">
            {(['tables', 'schema', 'indexes', 'migrations', 'intelligence', 'analyzer'] as const).map((t) => (
              <button key={t} className={`tab-button ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
                {t === 'tables' ? `Tables (${data.postgresql.tables.length})` : t === 'schema' ? 'Schema Viewer' : t === 'indexes' ? 'Indexes' : t === 'migrations' ? 'Migrations' : t === 'intelligence' ? 'DB Intelligence' : 'Read-Only SQL Analyzer'}
              </button>
            ))}
          </div>

          {tab === 'tables' ? (
            <section className="glass-card content-card table-panel">
              <div className="table-wrap"><table className="data-table"><thead><tr><th>Table</th><th>Live rows</th><th>Total size</th><th>Seq scans</th><th>Idx scans</th></tr></thead><tbody>{data.postgresql.tables.map((t) => <tr key={t.tableName}><td className="mono"><strong>{t.tableName}</strong></td><td className="mono">{t.rowCount}</td><td className="mono">{t.totalSize}</td><td className="mono">{t.seqScans}</td><td className="mono">{t.idxScans}</td></tr>)}</tbody></table></div>
            </section>
          ) : null}

          {tab === 'schema' ? (
            <section className="glass-card content-card table-panel">
              <div className="table-wrap"><table className="data-table"><thead><tr><th>Table</th><th>Column</th><th>Type</th><th>Nullable</th></tr></thead><tbody>{data.postgresql.columns.map((c, idx) => <tr key={`${c.tableName}-${c.columnName}-${idx}`}><td className="mono">{c.tableName}</td><td className="mono"><strong>{c.columnName}</strong></td><td className="mono">{c.dataType}</td><td>{c.isNullable}</td></tr>)}</tbody></table></div>
            </section>
          ) : null}

          {tab === 'indexes' ? (
            <section className="glass-card content-card table-panel">
              <div className="table-wrap"><table className="data-table"><thead><tr><th>Table</th><th>Index</th><th>Size</th><th>Scans</th></tr></thead><tbody>{data.postgresql.indexes.map((i) => <tr key={i.indexName}><td className="mono">{i.tableName}</td><td className="mono"><strong>{i.indexName}</strong></td><td className="mono">{i.indexSize}</td><td className="mono">{i.scans}</td></tr>)}</tbody></table></div>
            </section>
          ) : null}

          {tab === 'migrations' ? (
            <section className="glass-card content-card table-panel">
              <div className="table-wrap"><table className="data-table"><thead><tr><th>Migration Version</th><th>Applied At</th><th>Status</th></tr></thead><tbody>{data.postgresql.migrations.map((m) => <tr key={m.version}><td className="mono"><strong>{m.version}</strong></td><td className="mono">{new Date(m.appliedAt).toLocaleString()}</td><td><StatusBadge status="verified" /></td></tr>)}</tbody></table></div>
            </section>
          ) : null}

          {tab === 'intelligence' && intel ? (
            <div className="dev-two-col">
              <section className="glass-card content-card">
                <div className="section-title-row"><div><div className="eyebrow">POSTGRESQL INTELLIGENCE</div><h2>Cache, Deadlocks &amp; Locks</h2><p>{intel.readOnlyGuarantee}</p></div></div>
                <div className="snapshot-list">
                  <div><span>Cache Hit Ratio</span><strong className="mono">{intel.healthStats.cacheHitRatio}%</strong></div>
                  <div><span>Deadlocks</span><strong className="mono">{intel.healthStats.deadlocks}</strong></div>
                  <div><span>Temp Bytes</span><strong className="mono">{intel.healthStats.tempBytes}</strong></div>
                  {intel.locks.slice(0, 6).map((l, idx) => (
                    <div key={`${l.mode}-${idx}`}><span>Lock: {l.mode} ({l.granted ? 'granted' : 'waiting'})</span><strong className="mono">{l.count}</strong></div>
                  ))}
                </div>
              </section>
              <section className="glass-card content-card table-panel">
                <div className="section-title-row"><div><div className="eyebrow">INDEX ADVISOR</div><h2>Sequential scan hotspots</h2></div></div>
                {intel.indexRecommendations.length === 0 ? (
                  <div className="inline-empty">No sequential-scan index bottlenecks detected right now.</div>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead><tr><th>Table</th><th>Seq / Idx</th><th>Recommendation</th></tr></thead>
                      <tbody>
                        {intel.indexRecommendations.map((r) => (
                          <tr key={r.tableName}><td className="mono"><strong>{r.tableName}</strong></td><td className="mono">{r.seqScans} / {r.idxScans}</td><td>{r.recommendation}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          ) : null}

          {tab === 'analyzer' ? (
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">STRICTLY READ-ONLY</div><h2>Database Query Analyzer</h2><p>Executes inside a READ ONLY PostgreSQL transaction with a 3s timeout. Mutating statements are rejected.</p></div><CheckCircle2 size={18} className="section-title-icon" /></div>
              <form onSubmit={runQuery} className="stack-form">
                <Field label="Read-only SELECT query"><textarea rows={4} className="mono" value={sql} onChange={(e) => setSql(e.target.value)} required /></Field>
                <label className="scope-option"><input type="checkbox" checked={explain} onChange={(e) => setExplain(e.target.checked)} /><span>Run EXPLAIN (FORMAT JSON) execution plan</span></label>
                <button className="primary-button" type="submit"><Play size={14} />Run read-only analysis</button>
              </form>
              {queryResult ? (
                <div style={{ marginTop: 14 }}>
                  <div className="eyebrow" style={{ marginBottom: 6 }}>RESULT · {queryResult.rowCount} ROWS · {queryResult.durationMs} MS</div>
                  <pre className="code-block">{JSON.stringify(queryResult.rows, null, 2)}</pre>
                </div>
              ) : null}
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
