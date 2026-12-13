'use client';

import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCustomToken,
  verifyBeforeUpdateEmail,
  type User as FirebaseUser,
} from 'firebase/auth';
import { apiRequest } from './api';
import { getFirebaseAuthClient, isFirebaseClientConfigured } from './firebase';

interface PreparedFirebaseAccount {
  configured: boolean;
  firebaseUid: string;
  email: string;
  emailVerified: boolean;
  customToken: string;
}

async function ensureSignedInFirebaseUser(): Promise<FirebaseUser> {
  if (!isFirebaseClientConfigured()) {
    throw new Error('Verification service is not configured.');
  }
  const auth = getFirebaseAuthClient();
  if (!auth) {
    throw new Error('Authentication client could not be initialized.');
  }

  const prepared = await apiRequest<PreparedFirebaseAccount>('auth/prepare-firebase-account', {
    method: 'POST',
  });

  if (!auth.currentUser || auth.currentUser.uid !== prepared.firebaseUid) {
    const credential = await signInWithCustomToken(auth, prepared.customToken);
    return credential.user;
  }

  await auth.currentUser.reload();
  return auth.currentUser;
}

function getSafeActionCodeSettings() {
  if (typeof window === 'undefined') return undefined;
  const host = window.location.hostname.toLowerCase();
  const isAuthorizedOrigin =
    host === 'localhost' ||
    host.endsWith('.firebaseapp.com') ||
    host.endsWith('.web.app') ||
    host === 'fuelverse.vercel.app' ||
    host === 'fuelverse-devloperabhiram-4455.vercel.app';
  return isAuthorizedOrigin ? { url: `${window.location.origin}/auth/action`, handleCodeInApp: false } : undefined;
}

function isContinueUriError(error: unknown): boolean {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: unknown }).code) : '';
  return code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri';
}

export async function sendFirebaseVerificationEmail(): Promise<{ email: string; alreadyVerified: boolean }> {
  const fbUser = await ensureSignedInFirebaseUser();
  if (fbUser.emailVerified) {
    const idToken = await fbUser.getIdToken(true);
    await apiRequest('auth/sync-firebase-profile', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    return { email: fbUser.email ?? '', alreadyVerified: true };
  }

  const settings = getSafeActionCodeSettings();
  try {
    await sendEmailVerification(fbUser, settings);
  } catch (error) {
    if (settings && isContinueUriError(error)) {
      await sendEmailVerification(fbUser);
    } else {
      throw error;
    }
  }
  return { email: fbUser.email ?? '', alreadyVerified: false };
}

export async function sendFirebaseChangeEmail(newEmail: string, currentPassword?: string): Promise<{ newEmail: string }> {
  const normalized = newEmail.trim().toLowerCase();
  const prep = await apiRequest<{ ok: boolean; customToken: string; firebaseUid: string; currentEmail: string }>(
    'auth/request-email-change',
    {
      method: 'POST',
      body: JSON.stringify({ newEmail: normalized }),
    },
  );

  const auth = getFirebaseAuthClient();
  if (!auth) throw new Error('Authentication service is not configured.');

  let fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== prep.firebaseUid) {
    const credential = await signInWithCustomToken(auth, prep.customToken);
    fbUser = credential.user;
  }

  if (currentPassword && fbUser.email) {
    const emailCred = EmailAuthProvider.credential(fbUser.email, currentPassword);
    await reauthenticateWithCredential(fbUser, emailCred).catch(() => undefined);
  }

  const settings = getSafeActionCodeSettings();
  try {
    await verifyBeforeUpdateEmail(fbUser, normalized, settings);
  } catch (error) {
    if (settings && isContinueUriError(error)) {
      await verifyBeforeUpdateEmail(fbUser, normalized);
    } else {
      throw error;
    }
  }
  return { newEmail: normalized };
}

export async function syncFirebaseVerificationAndEmail(): Promise<{ emailChanged: boolean }> {
  const fbUser = await ensureSignedInFirebaseUser();
  await fbUser.reload();
  const idToken = await fbUser.getIdToken(true);
  const result = await apiRequest<{ emailChanged: boolean }>('auth/sync-firebase-profile', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
  return result;
}

export async function sendFirebaseForgotPasswordEmail(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) throw new Error('Enter your email address first.');
  const auth = getFirebaseAuthClient();
  if (!auth || !isFirebaseClientConfigured()) {
    throw new Error('Password recovery service is not configured in this environment.');
  }

  await fetch('/api/auth/prepare-firebase-reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: normalized }),
  }).catch(() => undefined);

  const settings = getSafeActionCodeSettings();
  try {
    await sendPasswordResetEmail(auth, normalized, settings);
  } catch (error) {
    if (settings && isContinueUriError(error)) {
      await sendPasswordResetEmail(auth, normalized);
    } else {
      throw error;
    }
  }
}
