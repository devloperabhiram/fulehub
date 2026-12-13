'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function ChangePasswordPage() {
  const router = useRouter();
  const { signOut } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('');
    if (newPassword !== confirmation) { setError('The new passwords do not match.'); return; }
    setSaving(true);
    try {
      await apiRequest('auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });
      await signOut();
      router.replace('/login?passwordChanged=1');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to change password.'); }
    finally { setSaving(false); }
  }

  return <div className="change-password-wrap"><section className="glass-card change-password-card"><div className="login-card-icon"><KeyRound size={20} /></div><div className="eyebrow">ACCOUNT SECURITY</div><h1>Choose a new password</h1><p>This account was provisioned by a platform administrator. Change the temporary password before continuing.</p><form onSubmit={submit} className="stack-form"><label className="form-field"><span>Temporary password</span><input type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required /></label><label className="form-field"><span>New password</span><input type="password" autoComplete="new-password" minLength={12} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required /></label><label className="form-field"><span>Confirm new password</span><input type="password" autoComplete="new-password" minLength={12} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} required /></label>{error ? <div className="form-error">{error}</div> : null}<button className="primary-button" disabled={saving}>{saving ? 'Updating password…' : 'Update password'}</button></form><div className="login-security"><ShieldCheck size={15} />Use at least 12 characters. Your other active sessions will be revoked.</div></section></div>;
}
