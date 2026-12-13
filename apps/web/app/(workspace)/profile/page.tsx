'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { CheckCircle2, SlidersHorizontal, UserCog } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { ErrorCard, Field, PageHeader } from '@/components/ui';
import { FirebaseAccountSecurity } from '@/components/firebase-account-security';

export default function SuperAdminProfilePage() {
  const { user, refresh } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [designation, setDesignation] = useState(user?.designation ?? 'Platform Super Admin');
  const [department, setDepartment] = useState(user?.department ?? 'Executive Operations');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    setError('');
    try {
      await apiRequest('auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, phone: phone || undefined, designation, department }),
      });
      await refresh();
      setNotice('Super Admin profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SUPER ADMIN / MY PROFILE & PREFERENCES"
        title="Personal Account & Security"
        description="Manage your Super Admin profile, email verification, verified email change, password security, and workspace preferences."
        action={
          <Link href="/preferences" className="secondary-button">
            <SlidersHorizontal size={15} />
            UI &amp; Sync Preferences
          </Link>
        }
      />
      {error ? <ErrorCard message={error} /> : null}
      {notice ? <div className="data-note"><CheckCircle2 size={15} /><span>{notice}</span></div> : null}

      <section className="glass-card content-card">
        <div className="section-title-row"><div><div className="eyebrow">PERSONAL DETAILS</div><h2>Super Admin identity</h2></div><UserCog size={18} className="section-title-icon" /></div>
        <form onSubmit={saveProfile} className="stack-form">
          <div className="form-two-col">
            <Field label="Full name"><input value={fullName} onChange={(e) => setFullName(e.target.value)} required /></Field>
            <Field label="Mobile number"><input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 ..." /></Field>
          </div>
          <div className="form-two-col">
            <Field label="Designation"><input value={designation} onChange={(e) => setDesignation(e.target.value)} /></Field>
            <Field label="Department"><input value={department} onChange={(e) => setDepartment(e.target.value)} /></Field>
          </div>
          <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Update profile'}</button>
        </form>
      </section>

      <FirebaseAccountSecurity />
    </div>
  );
}
