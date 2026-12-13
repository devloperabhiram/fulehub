const AUTH_CODE_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Invalid email or password.',
  'auth/wrong-password': 'Invalid email or password.',
  'auth/user-not-found': 'Invalid email or password.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/user-disabled': 'This account has been disabled or suspended.',
  'auth/too-many-requests': 'Too many sign-in attempts. Please wait a few minutes and try again.',
  'auth/network-request-failed': 'Network error while authenticating. Check your connection and try again.',
  'auth/popup-closed-by-user': 'Sign-in was cancelled before completion.',
  'auth/cancelled-popup-request': 'Sign-in was cancelled. Please try again.',
  'auth/popup-blocked': 'Sign-in popup was blocked by the browser. Redirecting to Google sign-in…',
  'auth/unauthorized-domain': 'Google Sign-In is restricted to authorized domains (use http://localhost:3000 or add this hostname in Firebase Console → Authentication → Settings → Authorized domains). Email & Password sign-in works from any LAN address.',
  'auth/unauthorized-continue-uri': 'Verification redirect URL is not in Firebase Authorized Domains. Using default Firebase action handler.',
  'auth/account-exists-with-different-credential': 'An account already exists with this email using a different sign-in method. Sign in with Email & Password or use Forgot Password.',
  'auth/requires-recent-login': 'Please enter your current password or sign in again to continue.',
  'auth/expired-action-code': 'This verification link has expired. Please request a new one.',
  'auth/invalid-action-code': 'This verification link is invalid or has already been used.',
  'auth/weak-password': 'Choose a stronger password with at least 12 characters.',
  'auth/email-already-in-use': 'This email address is already associated with another account.',
  'auth/operation-not-allowed': 'This sign-in provider is not enabled in Firebase Authentication Console.',
  'auth/internal-error': 'Internal authentication error. Please try again later.',
};

function extractAuthCode(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && code.startsWith('auth/')) return code;
  }
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const match = message.match(/\(?(auth\/[a-z0-9-]+)\)?/i);
  return match ? match[1].toLowerCase() : null;
}

export function formatAuthError(error: unknown, fallback = 'Authentication failed. Please try again.'): string {
  const code = extractAuthCode(error);
  if (code && AUTH_CODE_MESSAGES[code]) {
    return AUTH_CODE_MESSAGES[code];
  }
  if (code) {
    return fallback;
  }

  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  if (/internal server error/i.test(trimmed)) {
    return 'Internal authentication error. Service is temporarily unavailable, please try again later.';
  }

  if (/firebase|firestore|rtdb|next_public_firebase|identitytoolkit/i.test(trimmed)) {
    return fallback;
  }

  return trimmed;
}
