'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Bot, RefreshCw, Send, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useBusinessLanguage, type AppLanguage } from '@/lib/i18n';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type CopilotEntry = {
  id: string;
  language: string;
  question: string;
  answer: string;
  citations: Array<{ recordType: string; summary: string }>;
  confidencePct: number;
  requiresHumanApproval: boolean;
  createdAt: string;
};

export default function BusinessCopilotPage() {
  const { lang, setLang } = useBusinessLanguage();
  const [logs, setLogs] = useState<CopilotEntry[]>([]);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setLogs(await apiRequest<CopilotEntry[]>('business/copilot'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load AI Business Copilot.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function ask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!question.trim()) return;
    setBusy(true);
    setError('');
    try {
      const created = await apiRequest<CopilotEntry>('business/copilot/ask', {
        method: 'POST',
        body: JSON.stringify({ question, language: lang }),
      });
      setLogs((prev) => [created, ...prev]);
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to query Business Copilot.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="AI BUSINESS COPILOT · ENGLISH / हिन्दी / ଓଡ଼ିଆ"
        title="Multilingual AI Business Copilot"
        description="Ask natural-language questions about sales, cash flow, tank stock, and exceptions. Every answer cites authorised records and requires human approval for financial changes."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />

      <div className="data-note"><ShieldCheck size={15} /><span>AI Business Copilot cites actual PostgreSQL records only, distinguishes actuals from estimates, and never posts financial entries without authorised human approval.</span></div>
      {error ? <ErrorCard message={error} /> : null}

      <section className="glass-card content-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
          <div className="eyebrow">RESPONSE LANGUAGE</div>
          <div className="tab-strip">
            {(['en', 'hi', 'or'] as AppLanguage[]).map((c) => (
              <button key={c} type="button" className={`tab-button ${lang === c ? 'active' : ''}`} onClick={() => setLang(c)}>
                {c === 'en' ? 'English' : c === 'hi' ? 'हिन्दी (Hindi)' : 'ଓଡ଼ିଆ (Odia)'}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={ask} className="stack-form">
          <label className="form-field">
            <span>Ask about your petrol pump business</span>
            <textarea rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. Summarise total fuel sales, low stock tanks, and open exceptions today" required />
          </label>
          <button className="primary-button" type="submit" disabled={busy}><Send size={15} />{busy ? 'Analysing records…' : 'Ask AI Business Copilot'}</button>
        </form>
      </section>

      {loading && !logs.length ? <LoadingCard label="Loading Business Copilot history" /> : null}

      <div className="action-list">
        {logs.map((entry) => (
          <section key={entry.id} className="glass-card content-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Bot size={16} />
                <strong>{entry.question}</strong>
              </div>
              <div className="heading-actions">
                <StatusBadge status={entry.language.toUpperCase()} />
                <StatusBadge status={`CONFIDENCE ${entry.confidencePct}%`} />
              </div>
            </div>
            <p style={{ margin: '0 0 10px', lineHeight: 1.7 }}>{entry.answer}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {entry.citations.map((c, idx) => (
                <span key={`${entry.id}-${idx}`} className="date-chip">{c.recordType}: {c.summary}</span>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
