'use client';

import { useState } from 'react';
import { CheckCircle2, Copy, Mail, Send } from 'lucide-react';
import { formatAuthError } from '@/lib/auth-errors';
import { sendFirebaseForgotPasswordEmail } from '@/lib/firebase-email';
import { StatusBadge } from '@/components/ui';

export interface InvitationDelivery {
  email: string;
  emailSent?: boolean;
  delivery?: string;
  detail?: string;
  setupLink?: string | null;
}

export function InvitationNotice({
  eyebrow = 'SET-PASSWORD INVITATION',
  invitation,
}: {
  eyebrow?: string;
  invitation: InvitationDelivery;
}) {
  const [resending, setResending] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [copied, setCopied] = useState(false);

  async function resendEmail() {
    setResending(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      await sendFirebaseForgotPasswordEmail(invitation.email);
      setStatusMessage(`Set-password link re-sent to ${invitation.email}. Ask them to check Inbox & Spam.`);
    } catch (err) {
      setErrorMessage(formatAuthError(err, 'Unable to send set-password email right now.'));
    } finally {
      setResending(false);
    }
  }

  return (
    <section className="credential-card">
      <div className="credential-heading">
        <div>
          <div className="eyebrow">{eyebrow}</div>
          <h3>{invitation.emailSent ? `Set-password link sent to ${invitation.email}` : `Account provisioned for ${invitation.email}`}</h3>
        </div>
        <StatusBadge status={invitation.emailSent ? 'healthy' : 'warning'} />
      </div>
      <div className="credential-row">
        <span>Recipient email</span>
        <strong>{invitation.email}</strong>
      </div>
      <p>
        {invitation.detail ||
          'No random password is created. The user will receive a secure email link to choose their own password and sign in.'}
      </p>
      {statusMessage ? (
        <p style={{ color: '#0e7490', display: 'flex', alignItems: 'center', gap: 6 }}>
          <CheckCircle2 size={15} /> {statusMessage}
        </p>
      ) : null}
      {errorMessage ? <p style={{ color: '#b91c1c' }}>{errorMessage}</p> : null}
      <div className="heading-actions" style={{ marginTop: 10 }}>
        <button className="secondary-button small-button" type="button" onClick={() => void resendEmail()} disabled={resending}>
          <Send size={14} /> {resending ? 'Sending…' : 'Resend set-password email'}
        </button>
        {invitation.setupLink ? (
          <button
            className="secondary-button small-button"
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(invitation.setupLink!);
              setCopied(true);
              setTimeout(() => setCopied(false), 2500);
            }}
          >
            <Copy size={14} /> {copied ? 'Link copied' : 'Copy fallback setup link'}
          </button>
        ) : null}
        <span className="muted-copy" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Mail size={14} /> Link expires after one use
        </span>
      </div>
    </section>
  );
}
