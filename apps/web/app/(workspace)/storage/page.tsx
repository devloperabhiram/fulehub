'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Download, FileCheck2, FolderArchive, RefreshCw, ShieldAlert, Trash2, UploadCloud } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type StorageDocument = {
  id: string;
  organizationId: string | null;
  organizationName: string | null;
  stationName: string | null;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  category: string;
  status: string;
  uploadedByName: string;
  createdAt: string;
};

type StorageResponse = {
  configured: boolean;
  bucket: string | null;
  documents: StorageDocument[];
};

type OrgOption = { id: string; name: string };

export default function StorageVaultPage() {
  const { user } = useAuth();
  const [data, setData] = useState<StorageResponse | null>(null);
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [category, setCategory] = useState<'GENERAL' | 'LICENSE' | 'INVOICE' | 'SAFETY' | 'IDENTITY' | 'SUPPORT'>('GENERAL');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiRequest<StorageResponse>('storage/documents');
      setData(result);
      if (user?.platformRole === 'SUPER_ADMIN') {
        const orgList = await apiRequest<OrgOption[]>('organizations').catch(() => []);
        setOrgs(orgList);
      } else if (user?.platformRole === 'ADMIN') {
        const orgList = await apiRequest<OrgOption[]>('admins/assigned-organizations').catch(() => []);
        setOrgs(orgList);
        if (orgList[0] && !selectedOrgId) setSelectedOrgId(orgList[0].id);
      } else if (user?.memberships.length) {
        const orgList = user.memberships.map((m) => ({ id: m.organizationId, name: m.organizationName }));
        setOrgs(orgList);
        if (orgList[0] && !selectedOrgId) setSelectedOrgId(orgList[0].id);
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load document vault.');
    } finally {
      setLoading(false);
    }
  }, [user, selectedOrgId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !data?.configured) return;
    setUploading(true);
    setError('');
    setNotice('');
    try {
      const signed = await apiRequest<{ documentId: string; uploadUrl: string }>('storage/upload-url', {
        method: 'POST',
        body: JSON.stringify({
          ...(selectedOrgId ? { organizationId: selectedOrgId } : {}),
          fileName: file.name,
          contentType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          category,
        }),
      });

      const putResponse = await fetch(signed.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      if (!putResponse.ok) {
        throw new Error(`Direct document upload failed (${putResponse.status}). Please retry or contact support.`);
      }

      await apiRequest(`storage/${signed.documentId}/confirm`, { method: 'POST' });
      setFile(null);
      setNotice(`Uploaded ${file.name} to Document Vault.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(doc: StorageDocument) {
    try {
      const result = await apiRequest<{ downloadUrl: string }>(`storage/${doc.id}/download-url`);
      window.open(result.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate download URL.');
    }
  }

  async function handleDelete(doc: StorageDocument) {
    if (!window.confirm(`Remove "${doc.originalName}" from the document vault?`)) return;
    try {
      await apiRequest(`storage/${doc.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete document.');
    }
  }

  const canUpload = user?.platformRole === 'SUPER_ADMIN' || user?.platformRole === 'ADMIN' || ['OWNER', 'MANAGER', 'ACCOUNTANT', 'SUPERVISOR'].includes(user?.memberships[0]?.role ?? '');

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="OBJECT STORAGE / DOCUMENT VAULT"
        title="Document vault"
        description="Tenant-isolated receipts, licences, safety checklists and evidence files."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />

      {error ? <ErrorCard message={error} /> : null}
      {notice ? <div className="data-note"><FileCheck2 size={15} />{notice}</div> : null}

      {data && !data.configured ? (
        <section className="glass-card content-card admin-scope-card">
          <div className="scope-lock"><ShieldAlert size={20} /></div>
          <div>
            <h2>Document storage is awaiting configuration</h2>
            <p>
              Cloud object storage is not configured in this environment yet. Contact your platform administrator to enable uploads and downloads.
            </p>
          </div>
          <StatusBadge status="not_configured" />
        </section>
      ) : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row">
            <div><div className="eyebrow">UPLOAD FILE</div><h2>Store document</h2><p>{data?.bucket ? `Target bucket: ${data.bucket}` : 'Signed V4 URL upload'}</p></div>
            <UploadCloud size={19} className="section-title-icon" />
          </div>
          <form onSubmit={handleUpload} className="stack-form">
            <Field label="Organisation scope">
              <select
                value={selectedOrgId}
                onChange={(e) => setSelectedOrgId(e.target.value)}
                required={user?.platformRole !== 'SUPER_ADMIN'}
              >
                {user?.platformRole === 'SUPER_ADMIN' ? <option value="">Platform scope (Super Admin)</option> : null}
                {orgs.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
              </select>
            </Field>
            <Field label="Document category">
              <select value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
                <option value="GENERAL">General</option>
                <option value="LICENSE">Licence &amp; Compliance</option>
                <option value="INVOICE">Invoice &amp; Receipt</option>
                <option value="SAFETY">Safety &amp; Maintenance</option>
                <option value="IDENTITY">Identity Record</option>
                <option value="SUPPORT">Support Evidence</option>
              </select>
            </Field>
            <Field label="Select file (PDF, PNG, JPEG, WEBP, CSV, XLSX, DOCX · max 10 MB)">
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.xlsx,.docx"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                disabled={!data?.configured || !canUpload}
              />
            </Field>
            <button className="primary-button" type="submit" disabled={uploading || !file || !data?.configured || !canUpload}>
              {uploading ? 'Uploading…' : 'Upload document'}
              <UploadCloud size={16} />
            </button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row">
            <div><div className="eyebrow">VAULT REGISTRY</div><h2>Stored documents</h2><p>Authoritative metadata stored in PostgreSQL with tenant isolation.</p></div>
            <FolderArchive size={19} className="section-title-icon" />
          </div>
          {loading ? (
            <LoadingCard label="Loading document registry" />
          ) : !data?.documents.length ? (
            <div className="inline-empty">No documents registered in your scope yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th>Document</th><th>Scope</th><th>Category</th><th>Size</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {data.documents.map((doc) => (
                    <tr key={doc.id}>
                      <td><strong>{doc.originalName}</strong><span className="table-subline">{doc.uploadedByName} · {new Date(doc.createdAt).toLocaleDateString()}</span></td>
                      <td>{doc.organizationName ?? 'Platform'}</td>
                      <td>{doc.category}</td>
                      <td>{Math.max(1, Math.round(doc.sizeBytes / 1024))} KB</td>
                      <td><StatusBadge status={doc.status === 'ACTIVE' ? 'active' : 'not_configured'} /></td>
                      <td>
                        <div className="table-actions">
                          {doc.status === 'ACTIVE' && data.configured ? (
                            <button className="text-action" onClick={() => void handleDownload(doc)} title="Download"><Download size={14} /></button>
                          ) : null}
                          {canUpload ? (
                            <button className="danger-icon" onClick={() => void handleDelete(doc)} title="Delete"><Trash2 size={15} /></button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
