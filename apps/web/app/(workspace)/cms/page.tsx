'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Globe, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type CmsPageRow = {
  slug: string;
  title: string;
  sectionType: string;
  content: Record<string, unknown>;
  seoTitle: string | null;
  seoDescription: string | null;
  status: 'PUBLISHED' | 'DRAFT';
  updatedAt: string;
};

export default function SuperAdminCmsPage() {
  const [pages, setPages] = useState<CmsPageRow[]>([]);
  const [selected, setSelected] = useState<CmsPageRow | null>(null);
  const [title, setTitle] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [contentJson, setContentJson] = useState('{}');
  const [status, setStatus] = useState<'PUBLISHED' | 'DRAFT'>('PUBLISHED');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const list = await apiRequest<CmsPageRow[]>('super-admin/cms');
      setPages(list);
      if (list[0] && !selected) selectPage(list[0]);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load CMS pages.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  function selectPage(p: CmsPageRow) {
    setSelected(p);
    setTitle(p.title);
    setSeoTitle(p.seoTitle ?? '');
    setSeoDescription(p.seoDescription ?? '');
    setContentJson(JSON.stringify(p.content ?? {}, null, 2));
    setStatus(p.status);
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected) return;
    setNotice('');
    try {
      const parsed = JSON.parse(contentJson) as Record<string, unknown>;
      await apiRequest('super-admin/cms', {
        method: 'PUT',
        body: JSON.stringify({ slug: selected.slug, title, seoTitle, seoDescription, content: parsed, status }),
      });
      setNotice(`Saved CMS page "${selected.slug}".`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON or unable to save CMS page.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / WEBSITE & CMS"
        title="Public Website & Legal Content"
        description="Manage FUELVERSE homepage copy, pricing sections, SEO metadata, Privacy Policy, and Terms of Service."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {notice ? <div className="data-note"><CheckCircle2 size={15} /><span>{notice}</span></div> : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">CMS PAGES</div><h2>Managed routes</h2></div><Globe size={18} className="section-title-icon" /></div>
          {loading ? <LoadingCard label="Loading CMS pages" /> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Page</th><th>Type</th><th>Status</th><th>Edit</th></tr></thead>
                <tbody>
                  {pages.map((p) => (
                    <tr key={p.slug}>
                      <td><strong>{p.title}</strong><span className="table-subline mono">/{p.slug}</span></td>
                      <td>{p.sectionType}</td>
                      <td><StatusBadge status={p.status.toLowerCase()} /></td>
                      <td><button className="text-action" onClick={() => selectPage(p)}>Edit</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {selected ? (
          <section className="glass-card content-card">
            <div className="section-title-row"><div><div className="eyebrow">EDIT PAGE · /{selected.slug}</div><h2>{selected.title}</h2></div></div>
            <form onSubmit={save} className="stack-form">
              <div className="form-two-col">
                <Field label="Page title"><input value={title} onChange={(e) => setTitle(e.target.value)} required /></Field>
                <Field label="Status">
                  <select value={status} onChange={(e) => setStatus(e.target.value as 'PUBLISHED' | 'DRAFT')}>
                    <option value="PUBLISHED">PUBLISHED</option>
                    <option value="DRAFT">DRAFT</option>
                  </select>
                </Field>
              </div>
              <Field label="SEO Title"><input value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} /></Field>
              <Field label="SEO Description"><input value={seoDescription} onChange={(e) => setSeoDescription(e.target.value)} /></Field>
              <Field label="Structured JSON content"><textarea rows={6} className="mono" value={contentJson} onChange={(e) => setContentJson(e.target.value)} required /></Field>
              <button className="primary-button" type="submit">Save CMS content</button>
            </form>
          </section>
        ) : null}
      </div>
    </div>
  );
}
