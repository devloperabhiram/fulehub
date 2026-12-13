'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Radio, RefreshCw, RotateCcw, Send } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';

type EventStream = {
  id: string;
  eventType: string;
  producerService: string;
  consumerServices: string[];
  schemaVersion: string;
  queueName: string;
  orderingGuarantee: string;
};

type EventLog = {
  id: string;
  correlationId: string;
  eventType: string;
  producerService: string;
  consumerService: string;
  status: string;
  retryCount: number;
  errorDetail: string | null;
  createdAt: string;
};

type EventsPayload = {
  streams: EventStream[];
  logs: EventLog[];
  stats: { totalStreams: number; deliveredCount: number; deadLetterCount: number };
};

export default function DeveloperEventsPage() {
  const [data, setData] = useState<EventsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [streamForm, setStreamForm] = useState({ eventType: '', producerService: 'node-api', consumersCsv: 'java-hub,python-analytics', queueName: 'fuelverse.events' });
  const [testEventType, setTestEventType] = useState('fuel.telemetry.ingested');
  const [simulateFailure, setSimulateFailure] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await apiRequest<EventsPayload>('developer/events');
      setData(res);
      if (res.streams[0] && !res.streams.some((s) => s.eventType === testEventType)) {
        setTestEventType(res.streams[0].eventType);
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load event intelligence.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function registerStream(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('developer/events/streams', {
        method: 'POST',
        body: JSON.stringify({
          eventType: streamForm.eventType,
          producerService: streamForm.producerService,
          consumerServices: streamForm.consumersCsv.split(',').map((s) => s.trim()).filter(Boolean),
          queueName: streamForm.queueName,
        }),
      });
      setStreamForm({ eventType: '', producerService: 'node-api', consumersCsv: 'java-hub,python-analytics', queueName: 'fuelverse.events' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register event schema.');
    }
  }

  async function dispatchTest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('developer/events/publish-test', {
        method: 'POST',
        body: JSON.stringify({ eventType: testEventType, simulateFailure }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to dispatch test event.');
    }
  }

  async function replayEvent(id: string) {
    setError('');
    try {
      await apiRequest(`developer/events/logs/${id}/replay`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Replay failed.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="ENGINEERING & SERVICES / EVENT & MESSAGING INTELLIGENCE"
        title="Event & Queue Intelligence"
        description="Trace event schemas, producer-to-consumer delivery across Node.js, Java, and Python engines, and replay Dead Letter Queue (DLQ) events."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />

      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Loading event streams and queue history" /> : null}

      {data ? (
        <>
          <div className="stats-grid three-stat-grid">
            <StatCard label="Registered event schemas" value={data.stats.totalStreams} detail="Versioned contracts" icon={<Radio size={19} />} tone="mint" />
            <StatCard label="Delivered / Replayed" value={data.stats.deliveredCount} detail="Confirmed deliveries" icon={<Send size={19} />} tone="blue" />
            <StatCard label="Dead Letter Queue (DLQ)" value={data.stats.deadLetterCount} detail="Awaiting replay" icon={<RotateCcw size={19} />} tone="amber" />
          </div>

          <div className="dev-two-col">
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">EVENT SCHEMA REGISTRY</div><h2>Register event stream</h2></div><Plus size={18} className="section-title-icon" /></div>
              <form onSubmit={registerStream} className="stack-form">
                <Field label="Event type"><input className="mono" value={streamForm.eventType} onChange={(e) => setStreamForm({ ...streamForm, eventType: e.target.value })} placeholder="tank.dip.reconciled" required /></Field>
                <div className="form-two-col">
                  <Field label="Producer service"><input className="mono" value={streamForm.producerService} onChange={(e) => setStreamForm({ ...streamForm, producerService: e.target.value })} required /></Field>
                  <Field label="Queue name"><input className="mono" value={streamForm.queueName} onChange={(e) => setStreamForm({ ...streamForm, queueName: e.target.value })} required /></Field>
                </div>
                <Field label="Consumers (comma-separated)"><input className="mono" value={streamForm.consumersCsv} onChange={(e) => setStreamForm({ ...streamForm, consumersCsv: e.target.value })} required /></Field>
                <button className="primary-button" type="submit"><Plus size={15} />Register event schema</button>
              </form>
            </section>

            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">CORRELATION SANDBOX</div><h2>Test producer → consumer trace</h2></div><Send size={18} className="section-title-icon" /></div>
              <form onSubmit={dispatchTest} className="stack-form">
                <Field label="Event stream">
                  <select value={testEventType} onChange={(e) => setTestEventType(e.target.value)}>
                    {data.streams.map((s) => <option key={s.id} value={s.eventType}>{s.eventType} ({s.producerService})</option>)}
                  </select>
                </Field>
                <label className="scope-option">
                  <input type="checkbox" checked={simulateFailure} onChange={(e) => setSimulateFailure(e.target.checked)} />
                  <span>Simulate consumer failure (route to Dead Letter Queue)</span>
                </label>
                <button className="primary-button" type="submit"><Send size={15} />Dispatch correlation event</button>
              </form>
            </section>
          </div>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">SCHEMA CATALOG</div><h2>Active event contracts</h2></div></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Event Type</th><th>Producer</th><th>Consumers</th><th>Queue</th><th>Version</th></tr></thead>
                <tbody>
                  {data.streams.map((s) => (
                    <tr key={s.id}>
                      <td className="mono"><strong>{s.eventType}</strong></td>
                      <td className="mono">{s.producerService}</td>
                      <td className="mono">{s.consumerServices.join(', ')}</td>
                      <td className="mono">{s.queueName}</td>
                      <td><StatusBadge status={`v${s.schemaVersion}`} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">DELIVERY &amp; DLQ HISTORY</div><h2>Cross-engine event correlation logs</h2></div></div>
            {data.logs.length === 0 ? <div className="inline-empty">No events dispatched yet.</div> : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Correlation ID</th><th>Event</th><th>Flow</th><th>Status</th><th>Retries</th><th>Action</th></tr></thead>
                  <tbody>
                    {data.logs.map((l) => (
                      <tr key={l.id}>
                        <td className="mono"><strong>{l.correlationId}</strong></td>
                        <td className="mono">{l.eventType}</td>
                        <td className="mono">{l.producerService} → {l.consumerService}</td>
                        <td><StatusBadge status={l.status === 'DELIVERED' || l.status === 'REPLAYED' ? 'healthy' : 'unavailable'} /></td>
                        <td className="mono">{l.retryCount}</td>
                        <td>
                          {l.status === 'DEAD_LETTER' || l.status === 'FAILED' ? (
                            <button className="text-action" onClick={() => void replayEvent(l.id)}><RotateCcw size={12} /> Replay</button>
                          ) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
