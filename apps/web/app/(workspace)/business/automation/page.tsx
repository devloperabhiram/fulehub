'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Play, Plus, RefreshCw, Workflow } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type BusinessWorkflow = {
  id: string;
  name: string;
  description: string;
  triggerType: string;
  blocks: Array<{ id: string; type: string; label: string }>;
  lastStatus: string;
};

const BLOCKS = ['TRIGGER', 'CONDITION', 'ACTION', 'SCHEDULE', 'APPROVAL', 'NOTIFICATION', 'DELAY', 'RETRY', 'FAILURE_HANDLER'] as const;

export default function BusinessAutomationPage() {
  const [items, setItems] = useState<BusinessWorkflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [triggerType, setTriggerType] = useState('LOW_STOCK');
  const [blocks, setBlocks] = useState<Array<{ id: string; type: string; label: string }>>([
    { id: 'b1', type: 'TRIGGER', label: 'Tank book stock <= Reorder level' },
    { id: 'b2', type: 'APPROVAL', label: 'Manager / Owner approval' },
    { id: 'b3', type: 'NOTIFICATION', label: 'Send reorder alert' },
  ]);
  const [blockType, setBlockType] = useState<(typeof BLOCKS)[number]>('ACTION');
  const [blockLabel, setBlockLabel] = useState('');

  async function load() {
    setLoading(true);
    try {
      setItems(await apiRequest<BusinessWorkflow[]>('business/workflows'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load business workflows.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function createWorkflow(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/workflows', { method: 'POST', body: JSON.stringify({ name, description, triggerType, blocks }) });
      setName('');
      setDescription('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create workflow.');
    }
  }

  async function runWorkflow(id: string) {
    try {
      await apiRequest(`business/workflows/${id}/run`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Execution failed.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="BUSINESS AUTOMATION STUDIO"
        title="Visual Business Workflow Builder"
        description="Build automated petrol pump rules for low-stock alerts, shift closure reminders, overdue credit notifications, and approval escalations."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">WORKFLOW BUILDER</div><h2>Create business automation</h2></div><Workflow size={18} /></div>
          <form onSubmit={createWorkflow} className="stack-form">
            <Field label="Workflow name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Overdue Credit Reminder" required /></Field>
            <Field label="Description"><textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} required /></Field>
            <div className="form-two-col">
              <Field label="Block type">
                <select value={blockType} onChange={(e) => setBlockType(e.target.value as (typeof BLOCKS)[number])}>{BLOCKS.map((b) => <option key={b} value={b}>{b}</option>)}</select>
              </Field>
              <Field label="Block label">
                <div style={{ display: 'flex', gap: 6 }}>
                  <input value={blockLabel} onChange={(e) => setBlockLabel(e.target.value)} placeholder="Action detail" />
                  <button type="button" className="secondary-button small-button" onClick={() => { if (blockLabel.trim()) { setBlocks([...blocks, { id: `b-${Date.now()}`, type: blockType, label: blockLabel.trim() }]); setBlockLabel(''); } }}><Plus size={14} /></button>
                </div>
              </Field>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {blocks.map((b, i) => (
                <span key={b.id} className="date-chip">{b.type}: {b.label}{i < blocks.length - 1 ? <ArrowRight size={12} /> : null}</span>
              ))}
            </div>
            <button className="primary-button" type="submit">Save workflow</button>
          </form>
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">SAVED FLOWS</div><h2>Business automations ({items.length})</h2></div></div>
          {loading && !items.length ? <LoadingCard label="Loading workflows" /> : items.length === 0 ? <div className="inline-empty">No business workflows created yet.</div> : (
            <div className="action-list">
              {items.map((w) => (
                <div key={w.id} className="glass-card content-card" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong>{w.name}</strong>
                    <div className="heading-actions">
                      <StatusBadge status={w.lastStatus} />
                      <button className="primary-button small-button" onClick={() => void runWorkflow(w.id)}><Play size={12} /> Run</button>
                    </div>
                  </div>
                  <p style={{ margin: 0, fontSize: 11 }}>{w.description}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
