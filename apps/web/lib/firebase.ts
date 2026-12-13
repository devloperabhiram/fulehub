'use client';

import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from 'firebase/analytics';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getDatabase, type Database } from 'firebase/database';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() || '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() || '',
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID?.trim() || '',
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL?.trim() || '',
  firestoreDatabaseId: process.env.NEXT_PUBLIC_FIREBASE_FIRESTORE_DATABASE_ID?.trim() || '',
};

export function isFirebaseClientConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

export function isFirebaseRtdbClientConfigured(): boolean {
  return isFirebaseClientConfigured() && Boolean(firebaseConfig.databaseURL);
}

export function isFirebaseStorageClientConfigured(): boolean {
  return isFirebaseClientConfigured() && Boolean(firebaseConfig.storageBucket);
}

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseClientConfigured()) return null;
  if (getApps().length > 0) return getApp();
  return initializeApp({
    apiKey: firebaseConfig.apiKey,
    authDomain: firebaseConfig.authDomain || `${firebaseConfig.projectId}.firebaseapp.com`,
    projectId: firebaseConfig.projectId,
    ...(firebaseConfig.storageBucket ? { storageBucket: firebaseConfig.storageBucket } : {}),
    ...(firebaseConfig.messagingSenderId ? { messagingSenderId: firebaseConfig.messagingSenderId } : {}),
    appId: firebaseConfig.appId,
    ...(firebaseConfig.measurementId ? { measurementId: firebaseConfig.measurementId } : {}),
    ...(firebaseConfig.databaseURL ? { databaseURL: firebaseConfig.databaseURL } : {}),
  });
}

export function getFirebaseAuthClient(): Auth | null {
  const app = getFirebaseApp();
  return app ? getAuth(app) : null;
}

export function getFirebaseFirestoreClient(databaseId?: string): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  const targetDb = databaseId?.trim() || firebaseConfig.firestoreDatabaseId;
  return targetDb && targetDb !== '(default)' ? getFirestore(app, targetDb) : getFirestore(app);
}

export function getFirebaseRtdbClient(): Database | null {
  const app = getFirebaseApp();
  if (!app || !firebaseConfig.databaseURL) return null;
  return getDatabase(app);
}

export function getFirebaseStorageClient(): FirebaseStorage | null {
  const app = getFirebaseApp();
  if (!app || !firebaseConfig.storageBucket) return null;
  return getStorage(app);
}

export async function getFirebaseAnalyticsClient(): Promise<Analytics | null> {
  if (typeof window === 'undefined' || !firebaseConfig.measurementId) return null;
  const app = getFirebaseApp();
  if (!app) return null;
  const supported = await isAnalyticsSupported().catch(() => false);
  return supported ? getAnalytics(app) : null;
}
