'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, RefreshCw, ShieldCheck, UserPlus, UserRoundX } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';
import { InvitationNotice, type InvitationDelivery } from '@/components/invitation-notice';

type Organization = { id: string; name: string; slug: string };
type StationOption = { id: string; organizationId: string; organizationName: string; name: string; code: string };
type Admin = {
  id: string;
  email: string;
  fullName: string;
  category: string;
  isActive: boolean;
  deletedAt: string | null;
  organizationIds: string[];
  stationIds: string[];
  permissions: string[];
  scopeCount: number;
};
type Credential = InvitationDelivery;

export default function AdministratorsPage() {
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [stations, setStations] = useState<StationOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [credential, setCredential] = useState<Credential | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    category: 'Operations Admin',
    organizationIds: [] as string[],
    stationIds: [] as string[],
    permissions: ['dashboard.read', 'organizations.read'] as string[],
  });

  async function load() {
    setLoading(true);
    try {
      const [adminRows, orgRows, stationRows] = await Promise.all([
        apiRequest<Admin[]>(`admins?includeDeleted=${showDeleted}`),
        apiRequest<Organization[]>('organizations'),
        apiRequest<StationOption[]>('organizations/stations'),
      ]);
      setAdmins(adminRows);
      setOrganizations(orgRows);
      setStations(stationRows);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load administrator data.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, [showDeleted]);

  async function createAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(''); setCredential(null);
    try {
      const result = await apiRequest<{ admin: Admin; invitation: InvitationDelivery }>('admins', { method: 'POST', body: JSON.stringify(form) });
      setCredential({ ...result.invitation, email: result.admin.email });
      setForm({ fullName: '', email: '', category: 'Operations Admin', organizationIds: [], stationIds: [], permissions: ['dashboard.read', 'organizations.read'] });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create administrator.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleAdmin(admin: Admin) {
    try { await apiRequest(`admins/${admin.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !admin.isActive }) }); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to update administrator.'); }
  }

  async function resetPassword(admin: Admin) {
    if (!window.confirm(`Send a password setup link to ${admin.email}? Active sessions will be revoked.`)) return;
    try {
      const result = await apiRequest<InvitationDelivery>(`admins/${admin.id}/reset-password`, { method: 'POST' });
      setCredential({ ...result, email: admin.email });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send password setup link.');
    }
  }

  async function restoreAdmin(admin: Admin) {
    try { await apiRequest(`admins/${admin.id}/restore`, { method: 'POST' }); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to restore administrator.'); }
  }

  async function deleteAdmin(admin: Admin) {
    if (!window.confirm(`Soft-delete administrator ${admin.email}? Their active sessions will be revoked.`)) return;
    try { await apiRequest(`admins/${admin.id}`, { method: 'DELETE' }); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to remove administrator.'); }
  }

  function toggleOrganization(id: string) {
    setForm((current) => ({
      ...current,
      organizationIds: current.organizationIds.includes(id)
        ? current.organizationIds.filter((value) => value !== id)
        : [...current.organizationIds, id],
    }));
  }

  function toggleStation(id: string) {
    setForm((current) => ({
      ...current,
      stationIds: current.stationIds.includes(id)
        ? current.stationIds.filter((value) => value !== id)
        : [...current.stationIds, id],
    }));
  }

  function togglePermission(permission: string) {
    setForm((current) => ({
      ...current,
      permissions: current.permissions.includes(permission)
        ? current.permissions.filter((value) => value !== permission)
        : [...current.permissions, permission],
    }));
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / ACCESS CONTROL"
        title="Administrator management"
        description="Create individual Admin accounts, assign organisation or station scope and control account status."
        action={
          <div className="heading-actions">
            <button className="secondary-button" onClick={() => setShowDeleted((value) => !value)}>{showDeleted ? 'Hide deleted' : 'Show deleted'}</button>
            <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>
          </div>
        }
      />
      {error ? <ErrorCard message={error} /> : null}
      {credential ? (
        <InvitationNotice eyebrow="ADMIN PASSWORD SETUP INVITE" invitation={credential} />
      ) : null}

      <div className="content-grid admin-grid">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">NEW PLATFORM ADMIN</div><h2>Create administrator</h2><p>Every Admin gets a separate account and limited organisation or station scope.</p></div><UserPlus size={19} className="section-title-icon" /></div>
          <form className="stack-form" onSubmit={createAdmin}>
            <Field label="Full name"><input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Administrator name" required minLength={2} /></Field>
            <Field label="Email address"><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="admin@fuelverse.in" required /></Field>
            <Field label="Admin category">
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option>Customer Support Admin</option>
                <option>Subscription Admin</option>
                <option>Organisation Management Admin</option>
                <option>Operations Admin</option>
                <option>Reporting Admin</option>
                <option>Regional Admin</option>
              </select>
            </Field>
            <div className="form-field"><span>Custom permissions</span><div className="permission-picker">{permissionOptions.map((permission) => <label key={permission.key} className="scope-option"><input type="checkbox" checked={form.permissions.includes(permission.key)} onChange={() => togglePermission(permission.key)} /><span>{permission.label}</span></label>)}</div></div>
            <div className="form-field">
              <span>Organisation-wide access <small>(optional)</small></span>
              <div className="scope-picker">
                {organizations.length ? organizations.map((org) => (
                  <label key={org.id} className="scope-option"><input type="checkbox" checked={form.organizationIds.includes(org.id)} onChange={() => toggleOrganization(org.id)} /><span>{org.name}</span></label>
                )) : <span className="muted-copy">Create an organisation first to assign scope.</span>}
              </div>
            </div>
            <div className="form-field">
              <span>Station-specific access <small>(optional)</small></span>
              <div className="scope-picker">
                {stations.length ? stations.map((st) => (
                  <label key={st.id} className="scope-option"><input type="checkbox" checked={form.stationIds.includes(st.id)} onChange={() => toggleStation(st.id)} /><span>{st.organizationName} · {st.name} ({st.code})</span></label>
                )) : <span className="muted-copy">No stations available yet.</span>}
              </div>
            </div>
            <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Creating Admin…' : 'Create Admin account'}<UserPlus size={16} /></button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">ACCESS DIRECTORY</div><h2>Platform administrators</h2><p>Super Admin-controlled accounts and scopes.</p></div><ShieldCheck size={19} className="section-title-icon" /></div>
          {loading ? <LoadingCard label="Loading administrator accounts" /> : admins.length === 0 ? <div className="inline-empty">No Admin accounts have been created.</div> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Administrator</th><th>Category</th><th>Scopes</th><th>Permissions</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {admins.map((admin) => (
                    <tr key={admin.id}>
                      <td><strong>{admin.fullName}</strong><span className="table-subline">{admin.email}</span></td>
                      <td>{admin.category}</td>
                      <td>{admin.scopeCount} <span className="table-subline">{admin.organizationIds.length} org · {admin.stationIds?.length ?? 0} stn</span></td>
                      <td><PermissionEditor admin={admin} onSaved={() => void load()} /></td>
                      <td><StatusBadge status={admin.deletedAt ? 'deleted' : admin.isActive ? 'active' : 'suspended'} /></td>
                      <td>
                        <div className="table-actions">
                          {admin.deletedAt ? (
                            <button className="text-action" onClick={() => void restoreAdmin(admin)}>Restore</button>
                          ) : (
                            <>
                              <button className="text-action" onClick={() => void toggleAdmin(admin)}>{admin.isActive ? 'Suspend' : 'Activate'}</button>
                              <button className="danger-icon" title="Reset password" aria-label={`Reset password for ${admin.email}`} onClick={() => void resetPassword(admin)}><KeyRound size={15} /></button>
                              <button className="danger-icon" title="Soft delete" aria-label={`Delete ${admin.email}`} onClick={() => void deleteAdmin(admin)}><UserRoundX size={15} /></button>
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
    </div>
  );
}

const permissionOptions = [
  { key: 'dashboard.read', label: 'Dashboard' },
  { key: 'organizations.read', label: 'Organisations' },
  { key: 'stations.read', label: 'Stations' },
  { key: 'users.read', label: 'Users' },
  { key: 'reports.read', label: 'Reports' },
  { key: 'support.manage', label: 'Support' },
  { key: 'subscriptions.read', label: 'Subscriptions' },
];

function PermissionEditor({ admin, onSaved }: { admin: Admin; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(admin.permissions ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  function toggle(key: string) { setSelected((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key]); }
  async function save() {
    setSaving(true); setError('');
    try { await apiRequest(`admins/${admin.id}`, { method: 'PATCH', body: JSON.stringify({ permissions: selected }) }); setOpen(false); onSaved(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to save permissions.'); }
    finally { setSaving(false); }
  }
  return (
    <div className="permission-editor">
      <button className="text-action" onClick={() => { setSelected(admin.permissions ?? []); setOpen((value) => !value); }}>{(admin.permissions ?? []).length} permissions</button>
      {open ? (
        <div className="permission-popover">
          {permissionOptions.map((option) => <label key={option.key} className="scope-option"><input type="checkbox" checked={selected.includes(option.key)} onChange={() => toggle(option.key)} /><span>{option.label}</span></label>)}
          {error ? <small className="permission-error">{error}</small> : null}
          <button className="primary-button tiny-button" onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : 'Save permissions'}</button>
        </div>
      ) : null}
    </div>
  );
}
