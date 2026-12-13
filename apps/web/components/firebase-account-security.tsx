'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, KeyRound, Mail, MailCheck, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatAuthError } from '@/lib/auth-errors';
import { isFirebaseClientConfigured } from '@/lib/firebase';
import {
  sendFirebaseChangeEmail,
  sendFirebaseForgotPasswordEmail,
  sendFirebaseVerificationEmail,
  syncFirebaseVerificationAndEmail,
} from '@/lib/firebase-email';
import { StatusBadge } from '@/components/ui';

export function FirebaseAccountSecurity() {
  const router = useRouter();
  const { user, refresh, signOut } = useAuth();
  const verificationReady = isFirebaseClientConfigured();

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [newEmail, setNewEmail] = useState('');
  const [emailChangePassword, setEmailChangePassword] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  async function handleSendVerification() {
    setBusy('verify');
    setNotice('');
    setError('');
    try {
      const res = await sendFirebaseVerificationEmail();
      if (res.alreadyVerified) {
        await refresh();
        setNotice(`Email ${res.email} is already verified and synced with your FUELVERSE account.`);
      } else {
        setNotice(`Verification email sent to ${res.email}. Open your inbox and click the verification link, then click "Sync status".`);
      }
    } catch (err) {
      setError(formatAuthError(err, 'Unable to send verification email.'));
    } finally {
      setBusy(null);
    }
  }

  async function handleSyncStatus() {
    setBusy('sync');
    setNotice('');
    setError('');
    try {
      const res = await syncFirebaseVerificationAndEmail();
      await refresh();
      setNotice(
        res.emailChanged
          ? 'Your verified email change has been synced to FUELVERSE.'
          : 'Email verification status synced with your FUELVERSE account.',
      );
    } catch (err) {
      setError(formatAuthError(err, 'Unable to sync verification status.'));
    } finally {
      setBusy(null);
    }
  }

  async function handleChangeEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy('email');
    setNotice('');
    setError('');
    try {
      const res = await sendFirebaseChangeEmail(newEmail, emailChangePassword || undefined);
      setNewEmail('');
      setEmailChangePassword('');
      setNotice(
        `Verification link sent to ${res.newEmail}. Confirm the link in your new inbox, then click "Sync status" or sign in again.`,
      );
    } catch (err) {
      setError(formatAuthError(err, 'Unable to initiate email change.'));
    } finally {
      setBusy(null);
    }
  }

  async function handleForgotPasswordResetEmail() {
    if (!user?.email) return;
    setBusy('reset');
    setNotice('');
    setError('');
    try {
      await sendFirebaseForgotPasswordEmail(user.email);
      setNotice(`Password reset email dispatched to ${user.email}.`);
    } catch (err) {
      setError(formatAuthError(err, 'Unable to send password reset email.'));
    } finally {
      setBusy(null);
    }
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice('');
    setError('');
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setBusy('password');
    try {
      await apiRequest('auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      await signOut();
      router.replace('/login?passwordChanged=1');
    } catch (err) {
      setError(formatAuthError(err, 'Unable to update password.'));
    } finally {
      setBusy(null);
    }
  }

  if (!user) return null;

  return (
    <div className="page-stack">
      {error ? <div className="form-error">{error}</div> : null}
      {notice ? (
        <div className="data-note">
          <CheckCircle2 size={15} />
          <span>{notice}</span>
        </div>
      ) : null}

      <div className="content-grid two-columns">
        <section className="glass-card content-card">
          <div className="section-title-row">
            <div>
              <div className="eyebrow">EMAIL VERIFICATION</div>
              <h2>Email identity &amp; verification</h2>
              <p>Verify your primary email address and keep your account security status synchronized.</p>
            </div>
            <MailCheck size={19} className="section-title-icon" />
          </div>

          <div className="snapshot-list" style={{ marginBottom: 14 }}>
            <div>
              <span>Primary email</span>
              <strong>{user.email}</strong>
            </div>
            <div>
              <span>Verification status</span>
              <StatusBadge status={user.emailVerified ? 'healthy' : 'must_change_password'} />
            </div>
            <div>
              <span>Identity link</span>
              <StatusBadge status={user.firebaseLinked ? 'active' : 'not_configured'} />
            </div>
          </div>

          <div className="heading-actions">
            <button
              type="button"
              className="primary-button"
              disabled={!verificationReady || busy !== null}
              onClick={() => void handleSendVerification()}
            >
              <Mail size={15} />
              {busy === 'verify' ? 'Sending verification…' : 'Send verification email'}
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={!verificationReady || busy !== null}
              onClick={() => void handleSyncStatus()}
            >
              <RefreshCw size={15} />
              {busy === 'sync' ? 'Syncing…' : 'Sync status'}
            </button>
          </div>
          {!verificationReady ? (
            <div className="data-note" style={{ marginTop: 12 }}>
              <ShieldAlert size={15} />
              Email verification delivery is currently unavailable in this environment.
            </div>
          ) : null}
        </section>

        <section className="glass-card content-card">
          <div className="section-title-row">
            <div>
              <div className="eyebrow">VERIFIED EMAIL CHANGE</div>
              <h2>Change account email</h2>
              <p>Sends a verification link to the new address before updating your FUELVERSE login email.</p>
            </div>
            <Mail size={19} className="section-title-icon" />
          </div>
          <form onSubmit={handleChangeEmail} className="stack-form">
            <label className="form-field">
              <span>New email address</span>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="new.email@company.com"
                required
              />
            </label>
            <label className="form-field">
              <span>Current password (recommended for re-authentication)</span>
              <input
                type="password"
                value={emailChangePassword}
                onChange={(e) => setEmailChangePassword(e.target.value)}
                placeholder="Enter current password"
              />
            </label>
            <button className="primary-button" type="submit" disabled={!verificationReady || busy !== null}>
              <MailCheck size={15} />
              {busy === 'email' ? 'Sending change verification…' : 'Send email change verification'}
            </button>
          </form>
        </section>
      </div>

      <section className="glass-card content-card">
        <div className="section-title-row">
          <div>
            <div className="eyebrow">PASSWORD &amp; RECOVERY</div>
            <h2>Change password or send reset email</h2>
            <p>Updating your password here keeps all active account credentials synchronized.</p>
          </div>
          <KeyRound size={19} className="section-title-icon" />
        </div>

        <form onSubmit={handleChangePassword} className="stack-form">
          <div className="form-two-col">
            <label className="form-field">
              <span>Current password</span>
              <input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </label>
            <label className="form-field">
              <span>New password (min 12 chars)</span>
              <input
                type="password"
                autoComplete="new-password"
                minLength={12}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </label>
          </div>
          <label className="form-field">
            <span>Confirm new password</span>
            <input
              type="password"
              autoComplete="new-password"
              minLength={12}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </label>
          <div className="heading-actions">
            <button className="primary-button" type="submit" disabled={busy !== null}>
              <ShieldCheck size={15} />
              {busy === 'password' ? 'Updating password…' : 'Update password'}
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={!verificationReady || busy !== null}
              onClick={() => void handleForgotPasswordResetEmail()}
            >
              <Mail size={15} />
              {busy === 'reset' ? 'Sending reset link…' : 'Send password reset email'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
