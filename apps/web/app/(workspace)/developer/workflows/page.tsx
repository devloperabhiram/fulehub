'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Play, Plus, RefreshCw, Trash2, Workflow } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { GuardrailBanner } from '@/components/developer-ui';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

const BLOCK_TYPES = [
  'TRIGGER',
  'CONDITION',
  'ACTION',
  'DELAY',
  'API_REQUEST',
  'DATABASE_EVENT',
  'NOTIFICATION',
  'APPROVAL',
  'RETRY',
  'ERROR_HANDLER',
  'WORKFLOW_END',
] as const;

type WorkflowItem = {
  id: string;
  workflowKey: string;
  name: string;
  description: string;
  triggerType: string;
  blocks: Array<{ id: string; type: string; label: string }>;
  selfHealingEnabled: boolean;
  requiresApproval: boolean;
  maxRetries: number;
  lastStatus: string;
};

type WorkflowRun = {
  id: string;
  workflowName: string;
  status: string;
  durationMs: number | null;
  createdAt: string;
};

export default function DeveloperWorkflowsPage() {
  const [workflows, setWorkflows] = useState<WorkflowItem[]>([]);
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [triggerType, setTriggerType] = useState<'MANUAL' | 'SCHEDULE' | 'THRESHOLD' | 'WEBHOOK' | 'DATABASE_EVENT'>('THRESHOLD');
  const [selfHealingEnabled, setSelfHealingEnabled] = useState(true);
  const [requiresApproval, setRequiresApproval] = useState(true);
  const [maxRetries, setMaxRetries] = useState(3);
  const [blocks, setBlocks] = useState<Array<{ id: string; type: string; label: string }>>([
    { id: 'b1', type: 'TRIGGER', label: 'API Latency > 350ms' },
    { id: 'b2', type: 'CONDITION', label: 'Verify DB Pool > 80%' },
    { id: 'b3', type: 'APPROVAL', label: 'Developer approval gate' },
    { id: 'b4', type: 'WORKFLOW_END', label: 'Record audit trail' },
  ]);
  const [newBlockType, setNewBlockType] = useState<(typeof BLOCK_TYPES)[number]>('ACTION');
  const [newBlockLabel, setNewBlockLabel] = useState('');

  async function load() {
    setLoading(true);
    try {
      const res = await apiRequest<{ workflows: WorkflowItem[]; runs: WorkflowRun[] }>('developer/workflows');
      setWorkflows(res.workflows);
      setRuns(res.runs);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workflows.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function addBlock() {
    if (!newBlockLabel.trim()) return;
    setBlocks((prev) => [...prev, { id: `b-${Date.now().toString(36)}`, type: newBlockType, label: newBlockLabel.trim() }]);
    setNewBlockLabel('');
  }

  async function createWorkflow(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('developer/workflows', {
        method: 'POST',
        body: JSON.stringify({ name, description, triggerType, blocks, selfHealingEnabled, requiresApproval, maxRetries }),
      });
      setName('');
      setDescription('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create workflow.');
    }
  }

  async function runWorkflow(id: string) {
    setError('');
    try {
      await apiRequest(`developer/workflows/${id}/run`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run workflow.');
    }
  }

  async function approveRun(runId: string) {
    setError('');
    try {
      await apiRequest(`developer/workflows/runs/${runId}/approve`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="AUTOMATION & DEVELOPMENT / VISUAL WORKFLOW BUILDER"
        title="Visual Workflow Builder & Safe Self-Healing"
        description="Compose multi-step automation pipelines with Trigger, Condition, Action, Delay, API Request, DB Event, Notification, Approval, Retry, Error Handler, and End blocks."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />

      <GuardrailBanner
        title="Bounded Retry & Approval Guardrails"
        detail="Self-healing workflows enforce a maximum retry cap (0–5) to prevent infinite loops and pause at Approval blocks before critical production operations."
      />

      {error ? <ErrorCard message={error} /> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">WORKFLOW COMPOSER</div><h2>Build automation flow</h2></div><Workflow size={18} className="section-title-icon" /></div>
          <form onSubmit={createWorkflow} className="stack-form">
            <Field label="Workflow name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Queue Recovery Pipeline" required /></Field>
            <Field label="Description"><textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe trigger and safe remediation steps" required /></Field>
            <div className="form-two-col">
              <Field label="Trigger type">
                <select value={triggerType} onChange={(e) => setTriggerType(e.target.value as typeof triggerType)}>
                  <option value="THRESHOLD">Threshold Alert</option>
                  <option value="SCHEDULE">Schedule (Cron)</option>
                  <option value="DATABASE_EVENT">Database Event</option>
                  <option value="WEBHOOK">Webhook</option>
                  <option value="MANUAL">Manual</option>
                </select>
              </Field>
              <Field label="Max retry cap (0-5)">
                <input type="number" min={0} max={5} value={maxRetries} onChange={(e) => setMaxRetries(Number(e.target.value))} />
              </Field>
            </div>

            <div className="form-two-col">
              <Field label="Add block type">
                <select value={newBlockType} onChange={(e) => setNewBlockType(e.target.value as (typeof BLOCK_TYPES)[number])}>
                  {BLOCK_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </Field>
              <Field label="Block label">
                <div style={{ display: 'flex', gap: 6 }}>
                  <input value={newBlockLabel} onChange={(e) => setNewBlockLabel(e.target.value)} placeholder="Step action label" />
                  <button type="button" className="secondary-button small-button" onClick={addBlock}><Plus size={14} /></button>
                </div>
              </Field>
            </div>

            <div className="workflow-flow">
              {blocks.map((b, idx) => (
                <div key={b.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <div className="workflow-block-pill">
                    <span className="workflow-block-type">{b.type}</span>
                    <span>{b.label}</span>
                    <button type="button" className="danger-icon" style={{ width: 20, height: 20 }} onClick={() => setBlocks((prev) => prev.filter((item) => item.id !== b.id))}>
                      <Trash2 size={11} />
                    </button>
                  </div>
                  {idx < blocks.length - 1 ? <ArrowRight size={13} style={{ color: '#64748b' }} /> : null}
                </div>
              ))}
            </div>

            <label className="scope-option"><input type="checkbox" checked={selfHealingEnabled} onChange={(e) => setSelfHealingEnabled(e.target.checked)} /><span>Enable safe self-healing diagnostics</span></label>
            <label className="scope-option"><input type="checkbox" checked={requiresApproval} onChange={(e) => setRequiresApproval(e.target.checked)} /><span>Require developer approval before critical actions</span></label>
            <button className="primary-button" type="submit"><Plus size={15} />Save workflow</button>
          </form>
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">ACTIVE WORKFLOWS</div><h2>Visual pipelines ({workflows.length})</h2></div></div>
          {loading && !workflows.length ? <LoadingCard label="Loading workflows" /> : (
            <div className="action-list">
              {workflows.map((wf) => (
                <div key={wf.id} className="glass-card content-card" style={{ padding: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                    <div>
                      <strong style={{ fontSize: 13 }}>{wf.name}</strong>
                      <span className="table-subline">{wf.description}</span>
                    </div>
                    <div className="heading-actions">
                      <StatusBadge status={wf.lastStatus === 'SUCCESS' ? 'healthy' : wf.lastStatus === 'PENDING_APPROVAL' ? 'warning' : 'active'} />
                      <button className="primary-button small-button" onClick={() => void runWorkflow(wf.id)}><Play size={12} />Execute</button>
                    </div>
                  </div>
                  <div className="workflow-flow">
                    {wf.blocks.map((b, idx) => (
                      <div key={b.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span className="workflow-block-pill"><span className="workflow-block-type">{b.type}</span>{b.label}</span>
                        {idx < wf.blocks.length - 1 ? <ArrowRight size={12} style={{ color: '#64748b' }} /> : null}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="glass-card content-card table-panel">
        <div className="section-title-row"><div><div className="eyebrow">EXECUTION &amp; APPROVAL QUEUE</div><h2>Workflow runs</h2></div></div>
        {runs.length === 0 ? <div className="inline-empty">Execute a workflow above to inspect trace &amp; approval steps.</div> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Workflow</th><th>Status</th><th>Duration</th><th>Started</th><th>Approval</th></tr></thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.workflowName}</strong></td>
                    <td><StatusBadge status={r.status === 'SUCCESS' ? 'healthy' : r.status === 'PENDING_APPROVAL' ? 'warning' : 'unavailable'} /></td>
                    <td className="mono">{r.durationMs ? `${r.durationMs} ms` : '—'}</td>
                    <td className="mono">{new Date(r.createdAt).toLocaleString()}</td>
                    <td>
                      {r.status === 'PENDING_APPROVAL' ? (
                        <button className="text-action" onClick={() => void approveRun(r.id)}><CheckCircle2 size={13} /> Approve &amp; Complete</button>
                      ) : 'Verified'}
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
