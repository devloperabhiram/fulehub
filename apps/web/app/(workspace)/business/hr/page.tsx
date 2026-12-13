'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Mail, Plus, RefreshCw, Send, UserPlus, Users } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, Field, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';
import { InvitationNotice, type InvitationDelivery } from '@/components/invitation-notice';

type Station = { id: string; name: string };
type Employee = { id: string; fullName: string; phone: string | null; roleTitle: string; shiftPreference: string; monthlySalary: number; status: string; stationName: string | null };
type Attendance = { id: string; employeeName: string; attendanceDate: string; status: string; overtimeHours: number; advanceAmount: number };
type StaffAccount = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  stationName: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
};

export default function BusinessHrPage() {
  const [stations, setStations] = useState<Station[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>([]);
  const [staffInvite, setStaffInvite] = useState<InvitationDelivery | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [empForm, setEmpForm] = useState({ stationId: '', fullName: '', phone: '', roleTitle: 'Fuel Attendant', shiftPreference: 'MORNING', monthlySalary: 14000 });
  const [staffForm, setStaffForm] = useState({ fullName: '', email: '', role: 'ATTENDANT' as 'MANAGER' | 'ACCOUNTANT' | 'SUPERVISOR' | 'ATTENDANT' | 'FLEET_CUSTOMER' | 'CUSTOMER', stationId: '' });
  const [attForm, setAttForm] = useState({ employeeId: '', status: 'PRESENT' as 'PRESENT' | 'ABSENT' | 'LEAVE' | 'HALF_DAY', overtimeHours: 0, advanceAmount: 0, notes: '' });

  async function load() {
    setLoading(true);
    try {
      const [st, hr, staff] = await Promise.all([
        apiRequest<Station[]>('business/stations'),
        apiRequest<{ employees: Employee[]; attendance: Attendance[] }>('business/hr'),
        apiRequest<StaffAccount[]>('business/hr/staff-accounts').catch(() => [] as StaffAccount[]),
      ]);
      setStations(st);
      setEmployees(hr.employees);
      setAttendance(hr.attendance);
      setStaffAccounts(staff);
      if (st[0] && !empForm.stationId) setEmpForm((f) => ({ ...f, stationId: st[0].id }));
      if (st[0] && !staffForm.stationId) setStaffForm((f) => ({ ...f, stationId: st[0].id }));
      if (hr.employees[0] && !attForm.employeeId) setAttForm((f) => ({ ...f, employeeId: hr.employees[0].id }));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load HR module.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function addEmployee(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/hr/employees', { method: 'POST', body: JSON.stringify(empForm) });
      setEmpForm({ ...empForm, fullName: '', phone: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add employee.');
    }
  }

  async function inviteStaff(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setStaffInvite(null);
    try {
      const res = await apiRequest<{ invitation: InvitationDelivery }>('business/hr/staff-accounts', {
        method: 'POST',
        body: JSON.stringify({
          ...staffForm,
          stationId: staffForm.stationId || undefined,
        }),
      });
      setStaffInvite(res.invitation);
      setStaffForm((cur) => ({ ...cur, fullName: '', email: '' }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to invite staff login account.');
    }
  }

  async function resendStaffInvite(account: StaffAccount) {
    setError('');
    try {
      const res = await apiRequest<InvitationDelivery>(`business/hr/staff-accounts/${account.id}/resend-invite`, {
        method: 'POST',
      });
      setStaffInvite(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend setup link.');
    }
  }

  async function markAttendance(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('business/hr/attendance', { method: 'POST', body: JSON.stringify(attForm) });
      setAttForm({ ...attForm, overtimeHours: 0, advanceAmount: 0, notes: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record attendance.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="EMPLOYEE & HR MANAGEMENT"
        title="Staff Profiles, Attendance, Overtime & Payroll"
        description="Manage station staff profiles, shift allocations, daily attendance, leave, overtime hours, and salary advances."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {staffInvite ? (
        <InvitationNotice eyebrow="STAFF PASSWORD SETUP LINK" invitation={staffInvite} />
      ) : null}

      <div className="dev-two-col">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">PORTAL LOGIN INVITE</div><h2>Invite staff login (set password via email)</h2></div><UserPlus size={18} /></div>
          <form onSubmit={inviteStaff} className="stack-form">
            <div className="form-two-col">
              <Field label="Staff full name"><input value={staffForm.fullName} onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })} placeholder="Rajesh Sharma" required /></Field>
              <Field label="Email address"><input type="email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} placeholder="staff@pump.in" required /></Field>
            </div>
            <div className="form-two-col">
              <Field label="System role">
                <select value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as typeof staffForm.role })}>
                  <option value="MANAGER">Station Manager</option>
                  <option value="ACCOUNTANT">Accountant</option>
                  <option value="SUPERVISOR">Supervisor</option>
                  <option value="ATTENDANT">Fuel Attendant</option>
                  <option value="FLEET_CUSTOMER">Fleet Customer</option>
                  <option value="CUSTOMER">General Customer</option>
                </select>
              </Field>
              <Field label="Assigned station">
                <select value={staffForm.stationId} onChange={(e) => setStaffForm({ ...staffForm, stationId: e.target.value })}>
                  <option value="">All stations</option>
                  {stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Field>
            </div>
            <button className="primary-button" type="submit"><Mail size={15} /> Create account &amp; send set-password email</button>
          </form>
        </section>

        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">PORTAL ACCESS</div><h2>Staff login accounts ({staffAccounts.length})</h2></div><Users size={18} /></div>
          {staffAccounts.length === 0 ? (
            <div className="inline-empty">No station staff login accounts invited yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Member</th><th>Role / Station</th><th>Password</th><th>Action</th></tr></thead>
                <tbody>
                  {staffAccounts.map((sa) => (
                    <tr key={sa.id}>
                      <td><strong>{sa.fullName}</strong><span className="table-subline">{sa.email}</span></td>
                      <td>{sa.role} <span className="table-subline">{sa.stationName ?? 'All stations'}</span></td>
                      <td><StatusBadge status={sa.mustChangePassword ? 'pending' : 'healthy'} /></td>
                      <td>
                        <button className="text-action" type="button" onClick={() => void resendStaffInvite(sa)}>
                          <Send size={13} /> Resend setup link
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <div className="dev-two-col">
        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">STAFF DIRECTORY</div><h2>Add employee</h2></div><Plus size={18} /></div>
          <form onSubmit={addEmployee} className="stack-form">
            <div className="form-two-col">
              <Field label="Full name"><input value={empForm.fullName} onChange={(e) => setEmpForm({ ...empForm, fullName: e.target.value })} required /></Field>
              <Field label="Phone"><input value={empForm.phone} onChange={(e) => setEmpForm({ ...empForm, phone: e.target.value })} /></Field>
            </div>
            <div className="form-two-col">
              <Field label="Role title"><input value={empForm.roleTitle} onChange={(e) => setEmpForm({ ...empForm, roleTitle: e.target.value })} required /></Field>
              <Field label="Monthly salary (₹)"><input type="number" value={empForm.monthlySalary} onChange={(e) => setEmpForm({ ...empForm, monthlySalary: Number(e.target.value) })} /></Field>
            </div>
            <Field label="Station"><select value={empForm.stationId} onChange={(e) => setEmpForm({ ...empForm, stationId: e.target.value })}>{stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <button className="primary-button" type="submit">Add employee</button>
          </form>
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row"><div><div className="eyebrow">DAILY ROSTER</div><h2>Record attendance &amp; advance</h2></div><Users size={18} /></div>
          <form onSubmit={markAttendance} className="stack-form">
            <Field label="Employee"><select value={attForm.employeeId} onChange={(e) => setAttForm({ ...attForm, employeeId: e.target.value })} required>{employees.map((e) => <option key={e.id} value={e.id}>{e.fullName} ({e.roleTitle})</option>)}</select></Field>
            <div className="form-two-col">
              <Field label="Status"><select value={attForm.status} onChange={(e) => setAttForm({ ...attForm, status: e.target.value as typeof attForm.status })}><option value="PRESENT">PRESENT</option><option value="HALF_DAY">HALF_DAY</option><option value="LEAVE">LEAVE</option><option value="ABSENT">ABSENT</option></select></Field>
              <Field label="Overtime (hrs)"><input type="number" step="0.5" value={attForm.overtimeHours} onChange={(e) => setAttForm({ ...attForm, overtimeHours: Number(e.target.value) })} /></Field>
            </div>
            <Field label="Salary advance (₹)"><input type="number" value={attForm.advanceAmount} onChange={(e) => setAttForm({ ...attForm, advanceAmount: Number(e.target.value) })} /></Field>
            <button className="primary-button" type="submit">Save attendance</button>
          </form>
        </section>
      </div>

      {loading && !employees.length ? <LoadingCard label="Loading HR records" /> : null}

      <div className="dev-two-col">
        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">TEAM</div><h2>Employees ({employees.length})</h2></div></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Name</th><th>Role / Shift</th><th>Salary</th><th>Status</th></tr></thead>
              <tbody>
                {employees.map((e) => (
                  <tr key={e.id}><td><strong>{e.fullName}</strong><span className="table-subline">{e.stationName ?? 'All stations'}</span></td><td>{e.roleTitle} · {e.shiftPreference}</td><td className="mono">₹{e.monthlySalary.toLocaleString('en-IN')}</td><td><StatusBadge status="active" /></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="glass-card content-card table-panel">
          <div className="section-title-row"><div><div className="eyebrow">ATTENDANCE LOG</div><h2>Recent entries</h2></div></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Employee</th><th>Date</th><th>Status</th><th>OT / Advance</th></tr></thead>
              <tbody>
                {attendance.map((a) => (
                  <tr key={a.id}><td><strong>{a.employeeName}</strong></td><td className="mono">{new Date(a.attendanceDate).toLocaleDateString()}</td><td><StatusBadge status={a.status === 'PRESENT' ? 'healthy' : 'warning'} /></td><td className="mono">{a.overtimeHours}h · ₹{a.advanceAmount}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
