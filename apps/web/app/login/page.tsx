'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  getRedirectResult,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Fuel, KeyRound, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { formatAuthError } from '@/lib/auth-errors';
import { getFirebaseAuthClient, isFirebaseClientConfigured } from '@/lib/firebase';
import { sendFirebaseForgotPasswordEmail } from '@/lib/firebase-email';
import { homeForUser } from '@/lib/routing';

function getErrorStatus(error: unknown): number {
  if (typeof error === 'object' && error !== null && 'status' in error) {
    return Number((error as { status?: unknown }).status) || 0;
  }
  return 0;
}

export default function LoginPage() {
  const router = useRouter();
  const { signIn, signInWithFirebaseToken } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const recoveryReady = isFirebaseClientConfigured();

  useEffect(() => {
    const auth = getFirebaseAuthClient();
    if (!auth) return;
    let active = true;
    setRecoveryBusy(true);
    void getRedirectResult(auth)
      .then(async (credential) => {
        if (!active || !credential?.user) return;
        const idToken = await credential.user.getIdToken(true);
        const user = await signInWithFirebaseToken(idToken);
        if (!active) return;
        router.replace(user.mustChangePassword ? '/change-password' : homeForUser(user));
      })
      .catch((err) => {
        if (!active) return;
        setError(formatAuthError(err, 'Google sign-in could not be completed.'));
      })
      .finally(() => {
        if (active) setRecoveryBusy(false);
      });
    return () => {
      active = false;
    };
  }, [router, signInWithFirebaseToken]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const user = await signIn(email, password);
      router.replace(user.mustChangePassword ? '/change-password' : homeForUser(user));
    } catch (primaryErr) {
      const status = getErrorStatus(primaryErr);
      const isServerUnavailable = status >= 500;
      const auth = !isServerUnavailable ? getFirebaseAuthClient() : null;
      if (auth && recoveryReady) {
        try {
          const credential = await signInWithEmailAndPassword(auth, email, password);
          const idToken = await credential.user.getIdToken();
          const user = await signInWithFirebaseToken(idToken);
          router.replace(user.mustChangePassword ? '/change-password' : homeForUser(user));
          return;
        } catch (fallbackErr) {
          if (getErrorStatus(fallbackErr) >= 500) {
            setError(formatAuthError(fallbackErr, 'Internal authentication error. Please try again later.'));
            return;
          }
          // Fall back to sanitized primary error
        }
      }
      setError(formatAuthError(primaryErr, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    setRecoveryBusy(true);
    try {
      await sendFirebaseForgotPasswordEmail(resetEmail);
      setNotice(`If an active account matches ${resetEmail}, a password reset email has been dispatched.`);
      setForgotMode(false);
    } catch (err) {
      setError(formatAuthError(err, 'Unable to send password reset email. Please try again.'));
    } finally {
      setRecoveryBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    const auth = getFirebaseAuthClient();
    if (!auth) {
      setError('Google sign-in is not configured in this environment.');
      return;
    }
    setError('');
    setNotice('');
    setRecoveryBusy(true);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      const credential = await signInWithPopup(auth, provider);
      const idToken = await credential.user.getIdToken(true);
      const user = await signInWithFirebaseToken(idToken);
      router.replace(user.mustChangePassword ? '/change-password' : homeForUser(user));
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr) {
          setError(formatAuthError(redirectErr, 'Google sign-in could not be completed.'));
        }
      } else {
        setError(formatAuthError(err, 'Authentication error. Google sign-in could not be completed.'));
      }
    } finally {
      setRecoveryBusy(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-orb orb-one" /><div className="login-orb orb-two" />
      <div className="login-layout">
        <section className="login-story">
          <div className="brand-lockup login-brand"><div className="brand-mark"><Fuel size={22} /></div><div><div className="brand-name">FUELVERSE</div><div className="brand-caption">CONTROL THE FLOW</div></div></div>
          <div className="login-story-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> FUEL RETAIL OPERATING SYSTEM</div>
            <h1>Every station.<br /><span>One clear view.</span></h1>
            <p>A unified workspace for fuel operations, people, performance and platform control.</p>
            <div className="login-proof-row"><div className="proof-icon"><ShieldCheck size={18} /></div><div><strong>Built around accountable access</strong><span>Separate workspaces. Permission-led operations.</span></div></div>
          </div>
          <div className="login-story-footer">FUELVERSE · ENTERPRISE PLATFORM</div>
        </section>

        <section className="login-card glass-card">
          <div className="login-card-heading">
            <div className="login-card-icon">{forgotMode ? <KeyRound size={20} /> : <LockKeyhole size={20} />}</div>
            <div className="eyebrow">{forgotMode ? 'PASSWORD RECOVERY' : 'WELCOME BACK'}</div>
            <h2>{forgotMode ? 'Reset your password' : 'Sign in to FUELVERSE'}</h2>
            <p>{forgotMode ? 'We will send a secure password reset link to your registered email.' : 'Use the account provisioned for your workspace.'}</p>
          </div>

          {notice ? (
            <div className="data-note" style={{ marginBottom: 14 }}>
              <CheckCircle2 size={15} />
              <span>{notice}</span>
            </div>
          ) : null}

          {forgotMode ? (
            <form onSubmit={handleForgotPassword} className="login-form">
              <label className="form-field">
                <span>Registered email address</span>
                <div className="input-with-icon">
                  <Mail size={17} />
                  <input
                    type="email"
                    value={resetEmail}
                    onChange={(event) => setResetEmail(event.target.value)}
                    placeholder="name@company.com"
                    required
                  />
                </div>
              </label>
              {error ? <div className="form-error">{error}</div> : null}
              <button className="primary-button login-submit" type="submit" disabled={recoveryBusy || !recoveryReady}>
                {recoveryBusy ? 'Sending reset link…' : 'Send password reset email'}
                <ArrowRight size={17} />
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => { setForgotMode(false); setError(''); }}
              >
                Back to sign in
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="login-form">
              <label className="form-field"><span>Email address</span><div className="input-with-icon"><Mail size={17} /><input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@company.com" required /></div></label>
              <label className="form-field">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Password</span>
                  {recoveryReady ? (
                    <button
                      type="button"
                      className="text-action"
                      style={{ padding: 0 }}
                      onClick={() => { setResetEmail(email); setForgotMode(true); setError(''); setNotice(''); }}
                    >
                      Forgot password?
                    </button>
                  ) : null}
                </div>
                <div className="input-with-icon"><LockKeyhole size={17} /><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" required /><button type="button" className="password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
              </label>
              {error ? <div className="form-error">{error}</div> : null}
              <button className="primary-button login-submit" type="submit" disabled={submitting || recoveryBusy}>{submitting ? 'Signing in…' : 'Continue to workspace'}<ArrowRight size={17} /></button>
            </form>
          )}

          {recoveryReady ? (
            <div className="firebase-auth-box">
              <div className="firebase-divider"><span>OR CONTINUE WITH</span></div>
              <button type="button" className="secondary-button" style={{ width: '100%' }} onClick={() => void handleGoogleSignIn()} disabled={submitting || recoveryBusy}>
                <ShieldCheck size={15} />{recoveryBusy ? 'Connecting…' : 'Continue with Google'}
              </button>
            </div>
          ) : null}

          <div className="login-security"><ShieldCheck size={15} /><span>Protected session · Role-based access</span></div>
        </section>
      </div>
    </main>
  );
}
