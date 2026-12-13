'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Building2, Fuel, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';
import { DetailDrawer, ExportCsvButton } from '@/components/enterprise-ui';
import { InvitationNotice, type InvitationDelivery } from '@/components/invitation-notice';

type Organization = {
  id: string;
  name: string;
  slug: string;
  status: string;
  verificationStatus?: string;
  legalName?: string | null;
  gstin?: string | null;
  ownerPhone?: string | null;
  state?: string | null;
  city?: string | null;
  deletedAt: string | null;
  primaryContactName: string | null;
  primaryContactEmail: string | null;
  stationCount: number;
  memberCount: number;
  createdAt?: string;
};

type Station = {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  address: string | null;
  status: string;
};

type Created = {
  organization: Organization;
  ownerInvitation: InvitationDelivery & { mustChangePassword: boolean };
};

export default function OrganizationsPage() {
  const [items, setItems] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<Created | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [drawerOrg, setDrawerOrg] = useState<Organization | null>(null);
  const [form, setForm] = useState({
    name: '',
    slug: '',
    legalName: '',
    gstin: '',
    ownerFullName: '',
    ownerEmail: '',
    ownerPhone: '',
    state: '',
    city: '',
    stationName: 'Main Station',
    stationCode: 'MAIN',
  });

  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const [stations, setStations] = useState<Station[]>([]);
  const [stationForm, setStationForm] = useState({ name: '', code: '', address: '' });
  const [stationSaving, setStationSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setItems(await apiRequest<Organization[]>(`organizations?includeDeleted=${showDeleted}`));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load organisations.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, [showDeleted]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        (item.primaryContactEmail ?? '').toLowerCase().includes(q) ||
        (item.gstin ?? '').toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  async function loadStations(org: Organization) {
    setSelectedOrg(org);
    try {
      setStations(await apiRequest<Station[]>(`organizations/${org.id}/stations`));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load stations.');
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(''); setCreated(null);
    try {
      const result = await apiRequest<Created>('organizations', { method: 'POST', body: JSON.stringify(form) });
      setCreated(result);
      setForm({
        name: '', slug: '', legalName: '', gstin: '', ownerFullName: '', ownerEmail: '',
        ownerPhone: '', state: '', city: '', stationName: 'Main Station', stationCode: 'MAIN',
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create organisation.');
    } finally {
      setSaving(false);
    }
  }

  async function submitStation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedOrg) return;
    setStationSaving(true); setError('');
    try {
      await apiRequest(`organizations/${selectedOrg.id}/stations`, { method: 'POST', body: JSON.stringify(stationForm) });
      setStationForm({ name: '', code: '', address: '' });
      await Promise.all([loadStations(selectedOrg), load()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add station.');
    } finally {
      setStationSaving(false);
    }
  }

  async function toggleStationStatus(station: Station) {
    if (!selectedOrg) return;
    const status = station.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await apiRequest(`organizations/${selectedOrg.id}/stations/${station.id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await loadStations(selectedOrg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update station.');
    }
  }

  async function setStatus(item: Organization) {
    const status = item.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try { await apiRequest(`organizations/${item.id}`, { method: 'PATCH', body: JSON.stringify({ status }) }); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to update organisation.'); }
  }

  async function remove(item: Organization) {
    if (!window.confirm(`Soft-delete ${item.name}? You can restore it using the deleted-records view.`)) return;
    try { await apiRequest(`organizations/${item.id}`, { method: 'DELETE' }); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to delete organisation.'); }
  }

  async function restore(item: Organization) {
    try { await apiRequest(`organizations/${item.id}/restore`, { method: 'POST' }); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to restore organisation.'); }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / ORGANISATION MANAGEMENT"
        title="Organisations & business accounts"
        description="Register fuel retail businesses, verify legal & GSTIN profiles, provision owners, and manage stations."
        action={
          <div className="heading-actions">
            <input className="compact-search-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search org, slug, GSTIN…" />
            <select className="compact-search-input" style={{ minWidth: 130 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="INACTIVE">Inactive</option>
            </select>
            <ExportCsvButton filename="fuelverse-organisations.csv" rows={filtered} />
            <button className="secondary-button" onClick={() => setShowDeleted((value) => !value)}>{showDeleted ? 'Hide deleted' : 'Show deleted'}</button>
            <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>
          </div>
        }
      />
      {error ? <ErrorCard message={error} /> : null}
      {created ? (
        <InvitationNotice eyebrow="OWNER PASSWORD SETUP INVITE" invitation={created.ownerInvitation} />
      ) : null}

      <div className="content-grid org-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">NEW TENANT</div><h2>Create organisation</h2><p>Creates organisation, owner membership, and initial station transactionally.</p></div><div className="section-title-icon"><Plus size={19} /></div></div>
          <form onSubmit={submit} className="stack-form">
            <Field label="Business / organisation name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Sunrise Fuel Services" required minLength={2} /></Field>
            <div className="form-two-col">
              <Field label="Unique URL slug"><input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} placeholder="sunrise-fuel" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" /></Field>
              <Field label="GSTIN (optional)"><input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} placeholder="27AABCU9603R1ZM" /></Field>
            </div>
            <Field label="Legal business name (optional)"><input value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} placeholder="Sunrise Fuel Retail Pvt. Ltd." /></Field>
            <div className="form-two-col">
              <Field label="Owner full name"><input value={form.ownerFullName} onChange={(e) => setForm({ ...form, ownerFullName: e.target.value })} required /></Field>
              <Field label="Owner email"><input type="email" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} required /></Field>
            </div>
            <div className="form-two-col">
              <Field label="Owner phone"><input value={form.ownerPhone} onChange={(e) => setForm({ ...form, ownerPhone: e.target.value })} placeholder="+91 98..." /></Field>
              <Field label="State / City"><input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder="Maharashtra" /></Field>
            </div>
            <div className="form-two-col"><Field label="First station name"><input value={form.stationName} onChange={(e) => setForm({ ...form, stationName: e.target.value })} required /></Field><Field label="Station code"><input value={form.stationCode} onChange={(e) => setForm({ ...form, stationCode: e.target.value.toUpperCase() })} maxLength={24} required /></Field></div>
            <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Creating organisation…' : 'Create organisation'}<Plus size={16} /></button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">ORGANISATION DIRECTORY</div><h2>Registered organisations</h2><p>{filtered.length} records matching current filter.</p></div><Building2 size={19} className="section-title-icon" /></div>
          {loading ? <LoadingCard label="Loading organisations" /> : filtered.length === 0 ? <div className="inline-empty">No organisations match this filter.</div> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Organisation</th><th>Location / GSTIN</th><th>Stations</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.id}>
                      <td><button className="text-action" style={{ padding: 0, textAlign: 'left' }} onClick={() => setDrawerOrg(item)}><strong>{item.name}</strong></button><span className="table-subline">/{item.slug} · {item.primaryContactEmail ?? 'No contact'}</span></td>
                      <td>{item.state || '—'}<span className="table-subline">{item.gstin || 'No GSTIN'}</span></td>
                      <td><button className="text-action" onClick={() => void loadStations(item)}>{item.stationCount} stations</button></td>
                      <td><StatusBadge status={item.deletedAt ? 'deleted' : item.status.toLowerCase()} /></td>
                      <td>
                        <div className="table-actions">
                          {item.deletedAt ? (
                            <button className="text-action" onClick={() => void restore(item)}>Restore</button>
                          ) : (
                            <>
                              <button className="text-action" onClick={() => void setStatus(item)}>{item.status === 'ACTIVE' ? 'Suspend' : 'Activate'}</button>
                              <button className="danger-icon" onClick={() => void remove(item)} aria-label={`Delete ${item.name}`} title="Soft delete"><Trash2 size={15} /></button>
                            </>
                          )}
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

      {selectedOrg ? (
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">OUTLET MANAGEMENT</div><h2>Stations under {selectedOrg.name}</h2></div><Fuel size={19} className="section-title-icon" /></div>
          <div className="content-grid org-grid">
            <form onSubmit={submitStation} className="stack-form">
              <div className="form-two-col">
                <Field label="Station name"><input value={stationForm.name} onChange={(e) => setStationForm({ ...stationForm, name: e.target.value })} required /></Field>
                <Field label="Station code"><input value={stationForm.code} onChange={(e) => setStationForm({ ...stationForm, code: e.target.value.toUpperCase() })} maxLength={24} required /></Field>
              </div>
              <Field label="Address (optional)"><input value={stationForm.address} onChange={(e) => setStationForm({ ...stationForm, address: e.target.value })} /></Field>
              <button className="primary-button" type="submit" disabled={stationSaving}>{stationSaving ? 'Adding station…' : 'Add station'}<Plus size={16} /></button>
            </form>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Name</th><th>Code</th><th>Address</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {stations.map((st) => (
                    <tr key={st.id}>
                      <td><strong>{st.name}</strong></td><td>{st.code}</td><td>{st.address ?? 'Not specified'}</td>
                      <td><StatusBadge status={st.status.toLowerCase()} /></td>
                      <td><button className="text-action" onClick={() => void toggleStationStatus(st)}>{st.status === 'ACTIVE' ? 'Suspend' : 'Activate'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      <DetailDrawer open={Boolean(drawerOrg)} title={drawerOrg?.name ?? ''} subtitle="ORGANISATION PROFILE" onClose={() => setDrawerOrg(null)}>
        {drawerOrg ? (
          <div className="snapshot-list">
            <div><span>Legal Name</span><strong>{drawerOrg.legalName || drawerOrg.name}</strong></div>
            <div><span>Slug</span><strong className="mono">/{drawerOrg.slug}</strong></div>
            <div><span>GSTIN</span><strong className="mono">{drawerOrg.gstin || 'Not provided'}</strong></div>
            <div><span>Owner</span><strong>{drawerOrg.primaryContactName || '—'}</strong></div>
            <div><span>Owner Email</span><strong>{drawerOrg.primaryContactEmail || '—'}</strong></div>
            <div><span>Owner Phone</span><strong>{drawerOrg.ownerPhone || '—'}</strong></div>
            <div><span>Location</span><strong>{[drawerOrg.city, drawerOrg.state].filter(Boolean).join(', ') || '—'}</strong></div>
            <div><span>Stations / Members</span><strong>{drawerOrg.stationCount} / {drawerOrg.memberCount}</strong></div>
            <div><span>Verification</span><StatusBadge status={drawerOrg.verificationStatus ?? 'VERIFIED'} /></div>
          </div>
        ) : null}
      </DetailDrawer>
    </div>
  );
}
