'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { signOut as firebaseSignOut } from 'firebase/auth';
import { formatAuthError } from './auth-errors';
import { getFirebaseAuthClient } from './firebase';
import type { User } from './types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<User>;
  signInWithFirebaseToken: (idToken: string) => Promise<User>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/backend/auth/me', { cache: 'no-store' });
      if (!response.ok) {
        setUser(null);
        return;
      }
      setUser((await response.json()) as User);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signIn = useCallback(async (email: string, password: string) => {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const payload = (await response.json().catch(() => ({}))) as { user?: User; message?: string | string[] };
    if (!response.ok || !payload.user) {
      const rawMessage = Array.isArray(payload.message) ? payload.message.join(', ') : payload.message;
      const fallback =
        response.status >= 500
          ? 'Internal authentication error. Service is temporarily unavailable, please try again later.'
          : 'Unable to sign in. Check your credentials and try again.';
      throw new HttpError(formatAuthError(rawMessage, fallback), response.status);
    }
    setUser(payload.user);
    return payload.user;
  }, []);

  const signInWithFirebaseToken = useCallback(async (idToken: string) => {
    const response = await fetch('/api/auth/firebase-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    const payload = (await response.json().catch(() => ({}))) as { user?: User; message?: string | string[] };
    if (!response.ok || !payload.user) {
      const rawMessage = Array.isArray(payload.message) ? payload.message.join(', ') : payload.message;
      const fallback =
        response.status >= 500
          ? 'Internal authentication error. Service is temporarily unavailable, please try again later.'
          : 'Authentication failed. Please try again.';
      throw new HttpError(formatAuthError(rawMessage, fallback), response.status);
    }
    setUser(payload.user);
    return payload.user;
  }, []);

  const signOut = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    const fbAuth = getFirebaseAuthClient();
    if (fbAuth?.currentUser) {
      await firebaseSignOut(fbAuth).catch(() => undefined);
    }
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, signIn, signInWithFirebaseToken, signOut, refresh }),
    [user, loading, signIn, signInWithFirebaseToken, signOut, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
