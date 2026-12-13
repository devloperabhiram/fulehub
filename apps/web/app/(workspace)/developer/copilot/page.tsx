'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUpRight, Bot, FileText, RefreshCw, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { GuardrailBanner, ResponsiveSection } from '@/components/developer-ui';
import { ErrorCard, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';

type CopilotSession = {
  id: string;
  mode: 'EXPLAIN' | 'DIAGNOSE' | 'ANALYSE' | 'RECOMMEND';
  prompt: string;
  answer: string;
  confidencePct: number;
  evidence: {
    timestamp?: string;
    items?: Array<{ label: string; value: string; source: string }>;
  };
  recommendedActions?: Array<{ id: string; title: string; target: string; risk: string; requiresApproval: boolean }>;
  createdAt: string;
};

type CopilotOverview = {
  guardrailPolicy: { mode: string; autonomousProductionMutations: boolean; requiresDeveloperApprovalFor: string[] };
  liveContext: {
    overallHealth: string;
    activeServices: number;
    totalServices: number;
    apiAvgMs: number;
    apiP95Ms: number;
    apiP99Ms: number;
    errorRatePct: number;
    activeIncidents: number;
  };
  recentSessions: CopilotSession[];
};

type TechnicalReport = {
  reportType: string;
  generatedAt: string;
  generatedBy: string;
  advisoryOnly: boolean;
  summary: Record<string, string | number>;
  sections: Array<{ title: string; rows: string[] }>;
};

const QUICK_PROMPTS = [
  'Why is my Node.js backend responding slowly?',
  'Find the reason behind recent API failures.',
  'Which engine is consuming more memory?',
  'Analyse PostgreSQL performance and connections.',
  'Why is the Java Handler Hub disconnected?',
  'Generate a summary of critical system issues.',
];

export default function DeveloperCopilotPage() {
  const [data, setData] = useState<CopilotOverview | null>(null);
  const [mode, setMode] = useState<'EXPLAIN' | 'DIAGNOSE' | 'ANALYSE' | 'RECOMMEND'>('DIAGNOSE');
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [reportType, setReportType] = useState<'DAILY_SUMMARY' | 'WEEKLY_ENGINEERING' | 'ERROR_ANALYSIS' | 'PERFORMANCE' | 'SECURITY' | 'ENGINE_HEALTH' | 'DEPLOYMENT_QUALITY'>('DAILY_SUMMARY');
  const [report, setReport] = useState<TechnicalReport | null>(null);
  const [showRawReportJson, setShowRawReportJson] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<CopilotOverview>('developer/copilot'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load AI Ops Copilot.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function submitPrompt(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!prompt.trim()) return;
    setBusy(true);
    setError('');
    try {
      const created = await apiRequest<CopilotSession>('developer/copilot/ask', {
        method: 'POST',
        body: JSON.stringify({ mode, prompt }),
      });
      setPrompt('');
      setData((prev) =>
        prev ? { ...prev, recentSessions: [created, ...prev.recentSessions] } : prev,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Copilot query failed.');
    } finally {
      setBusy(false);
    }
  }

  async function runReport() {
    setReportBusy(true);
    setError('');
    try {
      setReport(
        await apiRequest<TechnicalReport>('developer/copilot/report', {
          method: 'POST',
          body: JSON.stringify({ reportType }),
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Report generation failed.');
    } finally {
      setReportBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="AI ENGINEERING INTELLIGENCE / COPILOT"
        title="FUELVERSE AI Ops Copilot"
        description="Read-only engineering assistant grounded in live Node.js, PostgreSQL, Python, Native, Java, and error telemetry."
        action={
          <button className="secondary-button" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} />
            Refresh context
          </button>
        }
      />

      <GuardrailBanner
        title="Read-Only Advisor Policy"
        detail="AI Ops Copilot analyses real telemetry and provides evidence-backed recommendations. Code changes, restarts, restores, and production deployments always require explicit developer approval."
      />

      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Initializing AI Ops Copilot telemetry context" /> : null}

      {data ? (
        <>
          <div className="stats-grid">
            <StatCard
              label="Active services"
              value={`${data.liveContext.activeServices}/${data.liveContext.totalServices}`}
              detail={`Health: ${data.liveContext.overallHealth}`}
              icon={<Bot size={19} />}
              tone="mint"
            />
            <StatCard
              label="API Latency (P95 / P99)"
              value={`${data.liveContext.apiP95Ms} ms`}
              detail={`Avg ${data.liveContext.apiAvgMs} ms · P99 ${data.liveContext.apiP99Ms} ms`}
              icon={<Sparkles size={19} />}
              tone="blue"
            />
            <StatCard
              label="Error rate (5xx)"
              value={`${data.liveContext.errorRatePct}%`}
              detail={`Open incidents: ${data.liveContext.activeIncidents}`}
              icon={<ShieldCheck size={19} />}
              tone="violet"
            />
            <StatCard
              label="Operating policy"
              value="Advisory"
              detail="Approval-gated actions only"
              icon={<FileText size={19} />}
              tone="amber"
            />
          </div>

          <div className="dev-split-grid">
            <ResponsiveSection
              eyebrow="4 OPERATING MODES"
              title="Ask FUELVERSE AI Ops"
              description="Select Explain, Diagnose, Analyse, or Recommend mode and ask about any system symptom."
              icon={<Bot size={19} />}
            >
              <div className="tab-strip" style={{ marginBottom: 14 }}>
                {(['EXPLAIN', 'DIAGNOSE', 'ANALYSE', 'RECOMMEND'] as const).map((m) => (
                  <button key={m} type="button" className={`tab-button ${mode === m ? 'active' : ''}`} onClick={() => setMode(m)}>
                    {m} MODE
                  </button>
                ))}
              </div>

              <div className="copilot-chip-row" style={{ marginBottom: 14 }}>
                {QUICK_PROMPTS.map((q) => (
                  <button key={q} type="button" className="copilot-chip" onClick={() => setPrompt(q)}>
                    {q}
                  </button>
                ))}
              </div>

              <form onSubmit={submitPrompt} className="stack-form" style={{ marginBottom: 18 }}>
                <label className="form-field">
                  <span>Engineering question ({mode} mode)</span>
                  <textarea
                    rows={3}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Ask about API latency, PostgreSQL locks, engine memory, or recent errors..."
                    required
                  />
                </label>
                <button className="primary-button" type="submit" disabled={busy}>
                  <Send size={15} />
                  {busy ? 'Analysing live telemetry…' : `Run ${mode.toLowerCase()} analysis`}
                </button>
              </form>

              <div className="copilot-chat-box">
                {data.recentSessions.length === 0 ? (
                  <div className="inline-empty">Ask a question above to inspect live system telemetry with confidence scores.</div>
                ) : (
                  data.recentSessions.map((session) => (
                    <article className="copilot-msg" key={session.id}>
                      <div className="copilot-msg-head">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <StatusBadge status={session.mode} />
                          <strong style={{ color: '#f1f5f9', fontSize: 11 }}>{session.prompt}</strong>
                        </div>
                        <span className="mono">
                          Confidence {session.confidencePct}% · {new Date(session.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="copilot-msg-body">{session.answer}</div>

                      {session.evidence?.items?.length ? (
                        <div className="snapshot-list">
                          {session.evidence.items.map((item) => (
                            <div key={item.label}>
                              <span>{item.label} ({item.source})</span>
                              <strong className="mono" style={{ fontSize: 11 }}>{item.value}</strong>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      {session.recommendedActions?.length ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          {session.recommendedActions.map((act) => (
                            <Link key={act.id} href={act.target} className="secondary-button small-button">
                              {act.title} {act.requiresApproval ? '(Approval gated)' : ''}
                              <ArrowUpRight size={13} />
                            </Link>
                          ))}
                        </div>
                      ) : null}
                    </article>
                  ))
                )}
              </div>
            </ResponsiveSection>

            <ResponsiveSection
              eyebrow="TECHNICAL REPORT GENERATOR"
              title="Automated system reports"
              description="Generate structured read-only engineering reports from live telemetry."
              icon={<FileText size={19} />}
            >
              <div className="stack-form">
                <label className="form-field">
                  <span>Report type</span>
                  <select value={reportType} onChange={(e) => setReportType(e.target.value as typeof reportType)}>
                    <option value="DAILY_SUMMARY">Daily System Summary</option>
                    <option value="WEEKLY_ENGINEERING">Weekly Engineering Report</option>
                    <option value="ERROR_ANALYSIS">Error Analysis Report</option>
                    <option value="PERFORMANCE">Performance Report</option>
                    <option value="SECURITY">Security Report</option>
                    <option value="ENGINE_HEALTH">Engine Health Report</option>
                    <option value="DEPLOYMENT_QUALITY">Deployment Quality Report</option>
                  </select>
                </label>
                <button type="button" className="primary-button" onClick={() => void runReport()} disabled={reportBusy}>
                  <FileText size={15} />
                  {reportBusy ? 'Generating live report…' : 'Generate technical report'}
                </button>
              </div>

              {report ? (
                <div style={{ marginTop: 18, display: 'grid', gap: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div className="eyebrow">{report.reportType} · {new Date(report.generatedAt).toLocaleString()}</div>
                    <div className="heading-actions">
                      <button type="button" className="secondary-button tiny-button" onClick={() => setShowRawReportJson((v) => !v)}>
                        {showRawReportJson ? 'Structured view' : 'View JSON'}
                      </button>
                      <button
                        type="button"
                        className="secondary-button tiny-button"
                        onClick={() => void navigator.clipboard.writeText(JSON.stringify(report, null, 2))}
                      >
                        Copy JSON
                      </button>
                    </div>
                  </div>

                  {showRawReportJson ? (
                    <pre className="code-block">{JSON.stringify(report, null, 2)}</pre>
                  ) : (
                    <>
                      <div className="snapshot-list">
                        {Object.entries(report.summary ?? {}).map(([k, v]) => (
                          <div key={k}>
                            <span>{k}</span>
                            <strong className="mono">{String(v)}</strong>
                          </div>
                        ))}
                      </div>
                      {report.sections.map((section) => (
                        <div key={section.title} style={{ padding: 12, borderRadius: 12, background: 'rgba(15, 23, 42, 0.38)', border: '1px solid rgba(148, 163, 184, 0.16)' }}>
                          <div className="eyebrow" style={{ marginBottom: 8 }}>{section.title}</div>
                          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6, fontSize: 13 }}>
                            {section.rows.map((row, idx) => (
                              <li key={`${section.title}-${idx}`}>{row}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              ) : null}
            </ResponsiveSection>
          </div>
        </>
      ) : null}
    </div>
  );
}
