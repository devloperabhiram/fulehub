'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Code2, Cpu, Layers3, Play, Power, RefreshCw, RotateCw, Server, Settings2, Workflow } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';
import { ConfirmModal } from '@/components/enterprise-ui';

type EngineRow = {
  key: string;
  label: string;
  engineType: string;
  healthUrl: string | null;
  version: string;
  dependencies: string[];
  configPublic: Record<string, unknown>;
  statusOverride: 'AUTO' | 'MAINTENANCE' | 'STOPPED';
  liveCheck: { status: string; configured: boolean; latencyMs?: number; detail?: string };
};

const iconMap: Record<string, typeof Server> = {
  node: Server,
  python: Code2,
  native: Cpu,
  java: Layers3,
  automation: Workflow,
};

export default function DeveloperEnginesPage() {
  const [engines, setEngines] = useState<EngineRow[]>([]);
  const [selected, setSelected] = useState<EngineRow | null>(null);
  const [healthUrl, setHealthUrl] = useState('');
  const [version, setVersion] = useState('');
  const [confirmAction, setConfirmAction] = useState<{ engine: EngineRow; action: 'RESTART_SIGNAL' | 'START_SIGNAL' | 'STOP_SIGNAL' } | null>(null);
  const [labEngine, setLabEngine] = useState<'python' | 'native' | 'java'>('python');
  const [labRoute, setLabRoute] = useState('/analyze/tank-variance');
  const [labPayload, setLabPayload] = useState(
    JSON.stringify({ readings: [{ tankId: 'MS-1', bookLiters: 12000, dipLiters: 11920 }, { tankId: 'HSD-1', bookLiters: 18500, dipLiters: 18495 }] }, null, 2),
  );
  const [labOutput, setLabOutput] = useState<{ mode: string; latencyMs: number; result: unknown } | null>(null);
  const [labBusy, setLabBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await apiRequest<{ engines: EngineRow[] }>('developer/engines');
      setEngines(res.engines);
      if (res.engines.length && !selected) {
        setSelected(res.engines[0]);
        setHealthUrl(res.engines[0].healthUrl ?? '');
        setVersion(res.engines[0].version);
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load engines.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  function selectEngine(e: EngineRow) {
    setSelected(e);
    setHealthUrl(e.healthUrl ?? '');
    setVersion(e.version);
  }

  async function saveEngineConfig(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (!selected) return;
    setNotice('');
    try {
      await apiRequest(`developer/engines/${selected.key}`, {
        method: 'PATCH',
        body: JSON.stringify({ healthUrl, version }),
      });
      setNotice(`Updated configuration for ${selected.label}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update engine config.');
    }
  }

  async function runProbe(engine: EngineRow) {
    setNotice('');
    try {
      const res = await apiRequest<{ probeResult?: { status: string; detail?: string; latencyMs?: number } }>(
        `developer/engines/${engine.key}/action`,
        { method: 'POST', body: JSON.stringify({ action: 'PROBE_HEALTH' }) },
      );
      setNotice(`Probe ${engine.key}: ${res.probeResult?.status ?? 'done'} (${res.probeResult?.detail ?? ''})`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Probe failed.');
    }
  }

  async function executeConfirmedAction() {
    if (!confirmAction) return;
    try {
      await apiRequest(`developer/engines/${confirmAction.engine.key}/action`, {
        method: 'POST',
        body: JSON.stringify({ action: confirmAction.action, reason: 'Authorized Developer Command Centre operation' }),
      });
      setNotice(`Executed ${confirmAction.action} on ${confirmAction.engine.label} (audit-logged).`);
      setConfirmAction(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
      setConfirmAction(null);
    }
  }

  function selectLabPreset(engine: 'python' | 'native' | 'java') {
    setLabEngine(engine);
    setLabOutput(null);
    if (engine === 'python') {
      setLabRoute('/analyze/tank-variance');
      setLabPayload(JSON.stringify({ readings: [{ tankId: 'MS-1', bookLiters: 12000, dipLiters: 11920 }, { tankId: 'HSD-1', bookLiters: 18500, dipLiters: 18495 }] }, null, 2));
    } else if (engine === 'native') {
      setLabRoute('/compute/flow-metrics');
      setLabPayload(JSON.stringify({ openingTotalizer: 1000, closingTotalizer: 1450.5, observedLiters: 450.2, temperatureC: 31.5, densityKgM3: 742 }, null, 2));
    } else {
      setLabRoute('/hub/dispatch');
      setLabPayload(JSON.stringify({ handler: 'LEDGER_BATCH', stationCode: 'MAIN', grossAmount: 125000, cashAmount: 45000, digitalAmount: 80000 }, null, 2));
    }
  }

  async function runLabWorkload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLabBusy(true);
    setError('');
    try {
      const payload = labPayload.trim() ? (JSON.parse(labPayload) as Record<string, unknown>) : {};
      const res = await apiRequest<{ mode: string; latencyMs: number; result: unknown }>(`developer/engines/${labEngine}/execute`, {
        method: 'POST',
        body: JSON.stringify({ route: labRoute, payload }),
      });
      setLabOutput(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Engine workload execution failed.');
    } finally {
      setLabBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="ENGINEERING / ENGINE CONTROL CENTRE"
        title="Engine Management"
        description="Monitor and control Node.js, Python Analytics, C/C++ Native, Java Hub, Automation, and Redis engines."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {notice ? <div className="data-note">{notice}</div> : null}
      {loading && !engines.length ? <LoadingCard label="Loading engine registry" /> : null}

      <div className="service-grid">
        {engines.map((engine) => {
          const Icon = iconMap[engine.key] ?? Server;
          function selectLabPreset(engine: 'python' | 'native' | 'java') {
    setLabEngine(engine);
    setLabOutput(null);
    if (engine === 'python') {
      setLabRoute('/analyze/tank-variance');
      setLabPayload(JSON.stringify({ readings: [{ tankId: 'MS-1', bookLiters: 12000, dipLiters: 11920 }, { tankId: 'HSD-1', bookLiters: 18500, dipLiters: 18495 }] }, null, 2));
    } else if (engine === 'native') {
      setLabRoute('/compute/flow-metrics');
      setLabPayload(JSON.stringify({ openingTotalizer: 1000, closingTotalizer: 1450.5, observedLiters: 450.2, temperatureC: 31.5, densityKgM3: 742 }, null, 2));
    } else {
      setLabRoute('/hub/dispatch');
      setLabPayload(JSON.stringify({ handler: 'LEDGER_BATCH', stationCode: 'MAIN', grossAmount: 125000, cashAmount: 45000, digitalAmount: 80000 }, null, 2));
    }
  }

  async function runLabWorkload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLabBusy(true);
    setError('');
    try {
      const payload = labPayload.trim() ? (JSON.parse(labPayload) as Record<string, unknown>) : {};
      const res = await apiRequest<{ mode: string; latencyMs: number; result: unknown }>(`developer/engines/${labEngine}/execute`, {
        method: 'POST',
        body: JSON.stringify({ route: labRoute, payload }),
      });
      setLabOutput(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Engine workload execution failed.');
    } finally {
      setLabBusy(false);
    }
  }

  return (
            <section className="glass-card service-card" key={engine.key} style={{ borderColor: selected?.key === engine.key ? '#22d3ee' : undefined }}>
              <div className="service-card-top">
                <div className={`service-icon ${engine.liveCheck.status}`}><Icon size={18} /></div>
                <StatusBadge status={engine.liveCheck.status} />
              </div>
              <h3>{engine.label}</h3>
              <p>{engine.liveCheck.detail ?? String(engine.configPublic?.role ?? '')}</p>
              <div className="service-card-foot">
                <span className="mono">v{engine.version} · {engine.statusOverride}</span>
                <div className="table-actions">
                  <button className="text-action" onClick={() => void runProbe(engine)}>Probe</button>
                  <button className="text-action" onClick={() => selectEngine(engine)}>Inspect</button>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {selected ? (
        <div className="content-grid two-columns">
          <section className="glass-card content-card">
            <div className="section-title-row">
              <div><div className="eyebrow">ENGINE CONFIGURATION</div><h2>{selected.label}</h2><p>Update health endpoint URL, version tag, and inspect dependencies.</p></div>
              <Settings2 size={18} className="section-title-icon" />
            </div>
            <form onSubmit={saveEngineConfig} className="stack-form">
              <Field label="Health endpoint URL (leave blank if unconfigured)"><input value={healthUrl} onChange={(e) => setHealthUrl(e.target.value)} placeholder="http://127.0.0.1:8000/health" /></Field>
              <Field label="Declared engine version"><input value={version} onChange={(e) => setVersion(e.target.value)} required /></Field>
              <div className="form-field">
                <span>Dependencies</span>
                <div className="heading-actions">
                  {(selected.dependencies ?? []).length ? selected.dependencies.map((d) => <StatusBadge key={d} status={d} />) : <span className="muted-copy">None</span>}
                </div>
              </div>
              <button className="primary-button" type="submit">Save engine config</button>
            </form>
          </section>

          <section className="glass-card content-card">
            <div className="section-title-row">
              <div><div className="eyebrow">SAFE OPERATIONS CENTRE</div><h2>Lifecycle &amp; diagnostics</h2><p>Controlled engine signals with explicit confirmation and PostgreSQL audit trail.</p></div>
              <Power size={18} className="section-title-icon" />
            </div>
            <div className="stack-form">
              <div className="snapshot-list">
                <div><span>Engine key</span><strong className="mono">{selected.key}</strong></div>
                <div><span>Live probe status</span><StatusBadge status={selected.liveCheck.status} /></div>
                <div><span>Control mode</span><strong className="mono">{selected.statusOverride}</strong></div>
              </div>
              <div className="heading-actions">
                <button type="button" className="secondary-button" onClick={() => void runProbe(selected)}><Play size={14} />Run diagnostics</button>
                <button type="button" className="secondary-button" onClick={() => setConfirmAction({ engine: selected, action: 'RESTART_SIGNAL' })}><RotateCw size={14} />Restart signal</button>
                {selected.key !== 'node' ? (
                  <>
                    <button type="button" className="secondary-button" onClick={() => setConfirmAction({ engine: selected, action: 'START_SIGNAL' })}>Start</button>
                    <button type="button" className="secondary-button" onClick={() => setConfirmAction({ engine: selected, action: 'STOP_SIGNAL' })}>Stop</button>
                  </>
                ) : null}
              </div>
            </div>
          </section>
        </div>
      ) : null}

      <section className="glass-card content-card">
        <div className="section-title-row">
          <div>
            <div className="eyebrow">MULTI-ENGINE EXECUTION LAB</div>
            <h2>Test Python (NumPy/Pandas), C/C++ Native &amp; Java Handler Hub</h2>
            <p>Dispatches real workloads to the self-made Python, Native C++, and Java engines and displays live computed results.</p>
          </div>
          <Play size={18} className="section-title-icon" />
        </div>
        <div className="tab-strip" style={{ marginBottom: 14 }}>
          <button type="button" className={`tab-button ${labEngine === 'python' ? 'active' : ''}`} onClick={() => selectLabPreset('python')}>
            Python Engine (NumPy + Pandas)
          </button>
          <button type="button" className={`tab-button ${labEngine === 'native' ? 'active' : ''}`} onClick={() => selectLabPreset('native')}>
            C/C++ Native Engine
          </button>
          <button type="button" className={`tab-button ${labEngine === 'java' ? 'active' : ''}`} onClick={() => selectLabPreset('java')}>
            Java Handler Hub &amp; Managing Engine
          </button>
        </div>
        <form onSubmit={runLabWorkload} className="stack-form">
          <div className="form-two-col">
            <Field label="Engine route">
              <select value={labRoute} onChange={(e) => setLabRoute(e.target.value)}>
                {labEngine === 'python' ? (
                  <>
                    <option value="/analyze/tank-variance">/analyze/tank-variance (NumPy + Pandas)</option>
                    <option value="/analyze/sales">/analyze/sales (Pandas DataFrame)</option>
                    <option value="/forecast/demand">/forecast/demand (NumPy Polyfit)</option>
                    <option value="/diagnostics">/diagnostics</option>
                  </>
                ) : labEngine === 'native' ? (
                  <>
                    <option value="/compute/flow-metrics">/compute/flow-metrics (15°C + CRC32)</option>
                    <option value="/diagnostics">/diagnostics</option>
                  </>
                ) : (
                  <>
                    <option value="/hub/dispatch">/hub/dispatch (Ledger Batch)</option>
                    <option value="/management/status">/management/status (JVM Pool)</option>
                    <option value="/management/gc">/management/gc</option>
                  </>
                )}
              </select>
            </Field>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button className="primary-button" type="submit" disabled={labBusy} style={{ width: '100%' }}>
                <Play size={14} />
                {labBusy ? 'Executing engine…' : `Execute on ${labEngine.toUpperCase()} engine`}
              </button>
            </div>
          </div>
          <Field label="Input JSON payload">
            <textarea rows={4} className="mono" value={labPayload} onChange={(e) => setLabPayload(e.target.value)} />
          </Field>
        </form>
        {labOutput ? (
          <div style={{ marginTop: 14 }}>
            <div className="eyebrow" style={{ marginBottom: 6 }}>
              ENGINE RESPONSE · MODE: {labOutput.mode.toUpperCase()} · {labOutput.latencyMs} MS
            </div>
            <pre className="code-block">{JSON.stringify(labOutput.result, null, 2)}</pre>
          </div>
        ) : null}
      </section>

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={`Confirm ${confirmAction?.action.replace('_', ' ') ?? ''}`}
        description={`Execute ${confirmAction?.action} on ${confirmAction?.engine.label}. This operation is recorded in the immutable audit trail.`}
        confirmLabel="Execute operation"
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => void executeConfirmedAction()}
      />
    </div>
  );
}
