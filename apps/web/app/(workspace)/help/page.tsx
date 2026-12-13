'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { BookOpen, Plus, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type HelpArticle = {
  id: string;
  slug: string;
  title: string;
  audience: string;
  category: string;
  summary: string;
  body: string;
  updatedAt: string;
};

export default function SuperAdminHelpPage() {
  const [articles, setArticles] = useState<HelpArticle[]>([]);
  const [form, setForm] = useState({ slug: '', title: '', audience: 'OWNER', category: 'GUIDE', summary: '', body: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setArticles(await apiRequest<HelpArticle[]>('super-admin/help'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load knowledge base.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('super-admin/help', { method: 'POST', body: JSON.stringify(form) });
      setForm({ slug: '', title: '', audience: 'OWNER', category: 'GUIDE', summary: '', body: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish help article.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / HELP & DOCUMENTATION"
        title="Platform Knowledge Base"
        description="Publish owner guides, admin runbooks, FAQs, and platform policy documentation."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">NEW ARTICLE</div><h2>Publish guide</h2></div><BookOpen size={18} className="section-title-icon" /></div>
          <form onSubmit={create} className="stack-form">
            <div className="form-two-col">
              <Field label="Slug"><input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} required /></Field>
              <Field label="Audience">
                <select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
                  <option value="OWNER">Owners</option>
                  <option value="ADMIN">Admins</option>
                  <option value="MANAGER">Managers</option>
                  <option value="USER">All Users</option>
                </select>
              </Field>
            </div>
            <Field label="Title"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></Field>
            <Field label="Summary"><input value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} required /></Field>
            <Field label="Article content"><textarea rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required /></Field>
            <button className="primary-button" type="submit"><Plus size={15} />Publish guide</button>
          </form>
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">PUBLISHED ARTICLES</div><h2>Knowledge base ({articles.length})</h2></div></div>
          {loading ? <LoadingCard label="Loading help articles" /> : (
            <div style={{ display: 'grid', gap: 12 }}>
              {articles.map((a) => (
                <article key={a.id} className="action-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                    <strong>{a.title}</strong>
                    <StatusBadge status={a.audience.toLowerCase()} />
                  </div>
                  <span style={{ fontSize: 10 }}>{a.summary}</span>
                  <p style={{ margin: 0, fontSize: 10, lineHeight: 1.6, opacity: 0.8 }}>{a.body}</p>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
