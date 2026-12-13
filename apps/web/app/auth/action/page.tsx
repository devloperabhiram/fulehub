'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { applyActionCode, confirmPasswordReset, signInWithEmailAndPassword, verifyPasswordResetCode } from 'firebase/auth';
import { ArrowLeft, CheckCircle2, Fuel, KeyRound, MailCheck, ShieldAlert } from 'lucide-react';
import { formatAuthError } from '@/lib/auth-errors';
import { getFirebaseAuthClient } from '@/lib/firebase';

function AuthActionContent() {
  const params = useSearchParams();
  const mode = params.get('mode') ?? '';
  const oobCode = params.get('oobCode') ?? '';

  const [status, setStatus] = useState<'loading' | 'ready' | 'done' | 'error'>('loading');
  const [message, setMessage] = useState('Validating verification link…');
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const auth = getFirebaseAuthClient();
    if (!auth) {
      setStatus('error');
      setMessage('Verification service is unavailable in this browser environment.');
      return;
    }
    if (!oobCode || !mode) {
      setStatus('error');
      setMessage('Invalid or incomplete verification link.');
      return;
    }

    let active = true;
    async function processAction() {
      try {
        if (!auth) return;
        if (mode === 'verifyEmail' || mode === 'verifyAndChangeEmail' || mode === 'recoverEmail') {
          await applyActionCode(auth, oobCode);
          if (!active) return;
          setStatus('done');
          setMessage(
            mode === 'verifyAndChangeEmail'
              ? 'Your new email address has been verified and updated. Sign in to sync your account.'
              : 'Your email address has been verified.',
          );
        } else if (mode === 'resetPassword') {
          const verifiedEmail = await verifyPasswordResetCode(auth, oobCode);
          if (!active) return;
          setEmail(verifiedEmail);
          setStatus('ready');
          setMessage(`Enter a new password for ${verifiedEmail}.`);
        } else {
          setStatus('error');
          setMessage(`Unsupported verification action "${mode}".`);
        }
      } catch (err) {
        if (!active) return;
        setStatus('error');
        setMessage(formatAuthError(err, 'This verification link has expired or already been used.'));
      }
    }

    void processAction();
    return () => {
      active = false;
    };
  }, [mode, oobCode]);

  async function handleResetSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const auth = getFirebaseAuthClient();
    if (!auth) return;
    if (newPassword.length < 12) {
      setMessage('Password must be at least 12 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await confirmPasswordReset(auth, oobCode, newPassword);
      if (email) {
        try {
          const cred = await signInWithEmailAndPassword(auth, email, newPassword);
          const idToken = await cred.user.getIdToken(true);
          await fetch('/api/auth/complete-password-setup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken, newPassword }),
          });
        } catch {
          // Backend login sync also verifies and updates password hash on first login
        }
      }
      setStatus('done');
      setMessage('Your password has been saved and activated. You can now sign in with your email and new password.');
    } catch (err) {
      setStatus('error');
      setMessage(formatAuthError(err, 'Unable to complete password setup. Please request a new link.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-orb orb-one" />
      <div className="login-orb orb-two" />
      <div className="change-password-wrap" style={{ position: 'relative', zIndex: 1, width: 'min(480px, 100%)' }}>
        <section className="glass-card change-password-card">
          <div className="brand-lockup" style={{ paddingBottom: 18 }}>
            <div className="brand-mark"><Fuel size={20} /></div>
            <div>
              <div className="brand-name">FUELVERSE</div>
              <div className="brand-caption">ACCOUNT VERIFICATION</div>
            </div>
          </div>

          <div className="login-card-icon">
            {status === 'done' ? <CheckCircle2 size={20} /> : status === 'error' ? <ShieldAlert size={20} /> : mode === 'resetPassword' ? <KeyRound size={20} /> : <MailCheck size={20} />}
          </div>
          <div className="eyebrow">ACCOUNT VERIFICATION</div>
          <h1>
            {mode === 'resetPassword'
              ? 'Reset password'
              : mode === 'verifyAndChangeEmail'
                ? 'Confirm email change'
                : 'Email verification'}
          </h1>
          <p>{message}</p>

          {status === 'ready' && mode === 'resetPassword' ? (
            <form onSubmit={handleResetSubmit} className="stack-form">
              <label className="form-field">
                <span>Account email</span>
                <input type="email" value={email} disabled />
              </label>
              <label className="form-field">
                <span>New password (min 12 chars)</span>
                <input
                  type="password"
                  minLength={12}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </label>
              <label className="form-field">
                <span>Confirm new password</span>
                <input
                  type="password"
                  minLength={12}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </label>
              <button className="primary-button" type="submit" disabled={submitting}>
                {submitting ? 'Updating password…' : 'Set new password'}
              </button>
            </form>
          ) : (
            <Link href="/login" className="primary-button" style={{ width: '100%', textDecoration: 'none' }}>
              <ArrowLeft size={15} />
              Return to FUELVERSE sign in
            </Link>
          )}
        </section>
      </div>
    </main>
  );
}

export default function AuthActionPage() {
  return (
    <Suspense fallback={<main className="full-loader"><span className="loader-dot" />Verifying email action</main>}>
      <AuthActionContent />
    </Suspense>
  );
}
