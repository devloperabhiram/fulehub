'use client';

import { useEffect, useState } from 'react';
import { signInWithCustomToken } from 'firebase/auth';
import { onDisconnect, onValue, ref, serverTimestamp, set } from 'firebase/database';
import { apiRequest } from './api';
import { getFirebaseAuthClient, getFirebaseRtdbClient, isFirebaseClientConfigured } from './firebase';
import type { User } from './types';

export interface FirebaseSessionState {
  serverConfigured: boolean;
  firestoreConfigured: boolean;
  rtdbConfigured: boolean;
  storageConfigured: boolean;
  rtdbConnected: boolean;
}

interface TokenResponse {
  configured: boolean;
  authConfigured: boolean;
  firestoreConfigured: boolean;
  rtdbConfigured: boolean;
  storageConfigured: boolean;
  customToken?: string;
  firebaseUid?: string;
}

export function useFirebaseSession(user: User | null): FirebaseSessionState {
  const [state, setState] = useState<FirebaseSessionState>({
    serverConfigured: false,
    firestoreConfigured: false,
    rtdbConfigured: false,
    storageConfigured: false,
    rtdbConnected: false,
  });

  useEffect(() => {
    if (!user) return;
    let active = true;
    let unsubscribeConnected: (() => void) | null = null;

    async function connect() {
      try {
        const tokenInfo = await apiRequest<TokenResponse>('auth/firebase-token');
        if (!active) return;

        setState((prev) => ({
          ...prev,
          serverConfigured: tokenInfo.configured,
          firestoreConfigured: tokenInfo.firestoreConfigured,
          rtdbConfigured: tokenInfo.rtdbConfigured,
          storageConfigured: tokenInfo.storageConfigured,
        }));

        if (tokenInfo.configured && tokenInfo.customToken && isFirebaseClientConfigured()) {
          const auth = getFirebaseAuthClient();
          const expectedUid = tokenInfo.firebaseUid ?? user?.id;
          if (auth && auth.currentUser?.uid !== expectedUid) {
            await signInWithCustomToken(auth, tokenInfo.customToken);
          }

          const rtdb = getFirebaseRtdbClient();
          if (rtdb && user) {
            const scopePath = user.platformRole
              ? 'platform'
              : user.memberships[0]
                ? `organizations/${user.memberships[0].organizationId}`
                : 'platform';
            const presenceRef = ref(rtdb, `presence/${scopePath}/${user.id}`);
            const connectedRef = ref(rtdb, '.info/connected');

            unsubscribeConnected = onValue(connectedRef, (snap) => {
              if (!active) return;
              const isOnline = snap.val() === true;
              setState((prev) => ({ ...prev, rtdbConnected: isOnline }));
              if (isOnline) {
                void onDisconnect(presenceRef).set({ online: false, updatedAt: serverTimestamp() });
                void set(presenceRef, { online: true, updatedAt: serverTimestamp() });
              }
            });
          }
        } else if (tokenInfo.rtdbConfigured) {
          await apiRequest('workspace/presence', { method: 'POST', body: JSON.stringify({ online: true }) }).catch(() => undefined);
        }
      } catch {
        // Keep session operational via primary NestJS + PostgreSQL backend even if Firebase is unconfigured
      }
    }

    void connect();

    return () => {
      active = false;
      if (unsubscribeConnected) unsubscribeConnected();
    };
  }, [user]);

  return state;
}
