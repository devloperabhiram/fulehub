import { BadRequestException, Injectable, Logger, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { App, applicationDefault, cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { Auth, DecodedIdToken, getAuth } from 'firebase-admin/auth';
import { Database, getDatabase } from 'firebase-admin/database';
import { Firestore, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getStorage, Storage } from 'firebase-admin/storage';
import { RequestUser } from '../common/types';

export interface FirebaseProbeResult {
  key: string;
  label: string;
  status: 'healthy' | 'unavailable' | 'not_configured';
  configured: boolean;
  latencyMs?: number;
  detail: string;
}

export interface UserPreferencesDoc {
  reducedMotion: boolean;
  compactTables: boolean;
  notificationsEnabled: boolean;
  defaultStationId: string | null;
  updatedAt: string;
}

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

@Injectable()
export class FirebaseService implements OnModuleInit {
  private readonly logger = new Logger(FirebaseService.name);
  private app: App | null = null;
  private initError: string | null = null;

  private readonly projectId = process.env.FIREBASE_PROJECT_ID?.trim() || undefined;
  private readonly clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim() || undefined;
  private readonly privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n').trim() || undefined;
  private readonly databaseURL = process.env.FIREBASE_DATABASE_URL?.trim() || undefined;
  private readonly storageBucket = process.env.FIREBASE_STORAGE_BUCKET?.trim() || undefined;
  private readonly firestoreDatabaseId = process.env.FIREBASE_FIRESTORE_DATABASE_ID?.trim() || undefined;
  private readonly webApiKey =
    process.env.FIREBASE_WEB_API_KEY?.trim() || process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || undefined;
  private readonly hasAdcPath = Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim());

  onModuleInit(): void {
    this.ensureInitialized();
  }

  private ensureInitialized(): App | null {
    if (this.app) return this.app;
    if (this.initError) return null;

    const hasServiceAccountEnv = Boolean(this.projectId && this.clientEmail && this.privateKey);
    if (!hasServiceAccountEnv && !this.hasAdcPath) {
      return null;
    }

    try {
      if (getApps().length > 0) {
        this.app = getApp();
        return this.app;
      }

      const credential = hasServiceAccountEnv
        ? cert({
            projectId: this.projectId,
            clientEmail: this.clientEmail,
            privateKey: this.privateKey,
          })
        : applicationDefault();

      this.app = initializeApp({
        credential,
        ...(this.projectId ? { projectId: this.projectId } : {}),
        ...(this.databaseURL ? { databaseURL: this.databaseURL } : {}),
        ...(this.storageBucket ? { storageBucket: this.storageBucket } : {}),
      });
      this.logger.log(`Firebase Admin initialized${this.projectId ? ` for project ${this.projectId}` : ''}.`);
      return this.app;
    } catch (error) {
      this.initError = error instanceof Error ? error.message : 'Firebase Admin initialization failed.';
      this.logger.warn(`Firebase Admin initialization skipped/failed: ${this.initError}`);
      return null;
    }
  }

  getStatus() {
    const app = this.ensureInitialized();
    const configured = Boolean(app);
    return {
      configured,
      projectId: this.projectId ?? null,
      authConfigured: configured,
      firestoreConfigured: configured,
      rtdbConfigured: configured && Boolean(this.databaseURL),
      storageConfigured: configured && Boolean(this.storageBucket),
      databaseURL: this.databaseURL ?? null,
      storageBucket: this.storageBucket ?? null,
      firestoreDatabaseId: this.firestoreDatabaseId ?? '(default)',
      initError: this.initError,
    };
  }

  private auth(): Auth {
    const app = this.ensureInitialized();
    if (!app) {
      throw new ServiceUnavailableException('Firebase Authentication is not configured on the server.');
    }
    return getAuth(app);
  }

  private firestore(): Firestore {
    const app = this.ensureInitialized();
    if (!app) {
      throw new ServiceUnavailableException('Cloud Firestore is not configured on the server.');
    }
    return this.firestoreDatabaseId && this.firestoreDatabaseId !== '(default)'
      ? getFirestore(app, this.firestoreDatabaseId)
      : getFirestore(app);
  }

  private rtdb(): Database {
    const app = this.ensureInitialized();
    if (!app || !this.databaseURL) {
      throw new ServiceUnavailableException('Firebase Realtime Database is not configured (FIREBASE_DATABASE_URL missing).');
    }
    return getDatabase(app);
  }

  private storage(): Storage {
    const app = this.ensureInitialized();
    if (!app || !this.storageBucket) {
      throw new ServiceUnavailableException('Firebase Storage is not configured (FIREBASE_STORAGE_BUCKET missing).');
    }
    return getStorage(app);
  }

  async verifyIdToken(idToken: string): Promise<DecodedIdToken> {
    return this.auth().verifyIdToken(idToken, true);
  }

  async createCustomToken(user: RequestUser, extraOrgIds: string[] = [], uidOverride?: string | null): Promise<string> {
    const orgIds: Record<string, boolean> = {};
    const orgRoles: Record<string, string> = {};
    for (const membership of user.memberships) {
      orgIds[membership.organizationId] = true;
      orgRoles[membership.organizationId] = membership.role;
    }
    for (const orgId of extraOrgIds) {
      orgIds[orgId] = true;
    }
    const targetUid = uidOverride?.trim() || user.id;
    return this.auth().createCustomToken(targetUid, {
      pgUserId: user.id,
      platformRole: user.platformRole,
      orgIds,
      orgRoles,
    });
  }

  async ensureFirebaseUser(params: {
    userId: string;
    email: string;
    fullName: string;
    existingFirebaseUid?: string | null;
    password?: string;
    emailVerified?: boolean;
  }): Promise<{ uid: string; email: string; emailVerified: boolean } | null> {
    if (!this.ensureInitialized()) return null;
    const auth = this.auth();
    const normalizedEmail = params.email.trim().toLowerCase();

    const applyMissingUpdates = async (record: { uid: string; email?: string; displayName?: string; emailVerified: boolean }) => {
      const updates: {
        email?: string;
        displayName?: string;
        emailVerified?: boolean;
        password?: string;
      } = {};
      if (record.email?.toLowerCase() !== normalizedEmail) updates.email = normalizedEmail;
      if (record.displayName !== params.fullName) updates.displayName = params.fullName;
      if (params.emailVerified === true && !record.emailVerified) updates.emailVerified = true;
      if (params.password) updates.password = params.password;

      if (Object.keys(updates).length > 0) {
        const updated = await auth.updateUser(record.uid, updates);
        return {
          uid: updated.uid,
          email: updated.email ?? normalizedEmail,
          emailVerified: updated.emailVerified,
        };
      }
      return {
        uid: record.uid,
        email: record.email ?? normalizedEmail,
        emailVerified: record.emailVerified,
      };
    };

    if (params.existingFirebaseUid) {
      try {
        const record = await auth.getUser(params.existingFirebaseUid);
        return await applyMissingUpdates(record);
      } catch {
        // Fall through to email / userId lookup if UID does not exist in Firebase Auth
      }
    }

    try {
      const byEmail = await auth.getUserByEmail(normalizedEmail);
      return await applyMissingUpdates(byEmail);
    } catch {
      // Check if an email-less shell record exists at userId (e.g. created by prior custom token sign-in)
      try {
        const byUserId = await auth.getUser(params.userId);
        return await applyMissingUpdates(byUserId);
      } catch {
        const created = await auth.createUser({
          uid: params.userId,
          email: normalizedEmail,
          displayName: params.fullName,
          emailVerified: Boolean(params.emailVerified),
          ...(params.password ? { password: params.password } : {}),
        });
        return {
          uid: created.uid,
          email: created.email ?? normalizedEmail,
          emailVerified: created.emailVerified,
        };
      }
    }
  }

  async syncFirebasePassword(firebaseUid: string | null | undefined, newPassword: string): Promise<boolean> {
    if (!firebaseUid || !this.ensureInitialized()) return false;
    try {
      await this.auth().updateUser(firebaseUid, { password: newPassword });
      return true;
    } catch (error) {
      this.logger.warn(`Failed to sync password to Firebase Auth for UID ${firebaseUid}: ${error instanceof Error ? error.message : 'unknown'}`);
      return false;
    }
  }

  async syncFirebaseEmail(firebaseUid: string | null | undefined, newEmail: string): Promise<boolean> {
    if (!firebaseUid || !this.ensureInitialized()) return false;
    try {
      await this.auth().updateUser(firebaseUid, { email: newEmail.trim().toLowerCase(), emailVerified: false });
      return true;
    } catch (error) {
      this.logger.warn(`Failed to sync email to Firebase Auth for UID ${firebaseUid}: ${error instanceof Error ? error.message : 'unknown'}`);
      return false;
    }
  }

  private isUnauthorizedContinueError(error: unknown): boolean {
    const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: unknown }).code) : '';
    const msg = error instanceof Error ? error.message : String(error ?? '');
    return (
      code.includes('unauthorized-continue-uri') ||
      code.includes('invalid-continue-uri') ||
      msg.includes('UNAUTHORIZED_CONTINUE_URI') ||
      msg.includes('INVALID_CONTINUE_URI')
    );
  }

  async generateEmailVerificationLink(email: string, continueUrl?: string): Promise<string | null> {
    if (!this.ensureInitialized()) return null;
    const normalized = email.trim().toLowerCase();
    try {
      return await this.auth().generateEmailVerificationLink(normalized, continueUrl ? { url: continueUrl } : undefined);
    } catch (error) {
      if (continueUrl && this.isUnauthorizedContinueError(error)) {
        return this.auth().generateEmailVerificationLink(normalized);
      }
      throw error;
    }
  }

  async generatePasswordResetLink(email: string, continueUrl?: string): Promise<string | null> {
    if (!this.ensureInitialized()) return null;
    const normalized = email.trim().toLowerCase();
    try {
      return await this.auth().generatePasswordResetLink(normalized, continueUrl ? { url: continueUrl } : undefined);
    } catch (error) {
      if (continueUrl && this.isUnauthorizedContinueError(error)) {
        return this.auth().generatePasswordResetLink(normalized);
      }
      throw error;
    }
  }

  async generateVerifyAndChangeEmailLink(email: string, newEmail: string, continueUrl?: string): Promise<string | null> {
    if (!this.ensureInitialized()) return null;
    const normalized = email.trim().toLowerCase();
    const targetEmail = newEmail.trim().toLowerCase();
    try {
      return await this.auth().generateVerifyAndChangeEmailLink(
        normalized,
        targetEmail,
        continueUrl ? { url: continueUrl } : undefined,
      );
    } catch (error) {
      if (continueUrl && this.isUnauthorizedContinueError(error)) {
        return this.auth().generateVerifyAndChangeEmailLink(normalized, targetEmail);
      }
      throw error;
    }
  }

  async sendPasswordSetupEmail(
    email: string,
    continueUrl?: string,
  ): Promise<{ sent: boolean; detail: string; actionLink: string | null }> {
    if (!this.ensureInitialized()) {
      return {
        sent: false,
        detail: 'Firebase Authentication is not configured on the server.',
        actionLink: null,
      };
    }

    const normalized = email.trim().toLowerCase();
    if (this.webApiKey) {
      const dispatch = async (url?: string) => {
        const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(this.webApiKey!)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requestType: 'PASSWORD_RESET',
            email: normalized,
            ...(url ? { continueUrl: url, canHandleCodeInApp: false } : {}),
          }),
        });
        const payload = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        return { ok: res.ok, errorMessage: payload.error?.message ?? `HTTP ${res.status}` };
      };

      try {
        let attempt = await dispatch(continueUrl);
        if (
          !attempt.ok &&
          continueUrl &&
          (attempt.errorMessage.includes('UNAUTHORIZED_CONTINUE_URI') || attempt.errorMessage.includes('INVALID_CONTINUE_URI'))
        ) {
          attempt = await dispatch(undefined);
        }
        if (attempt.ok) {
          return {
            sent: true,
            detail: `Password setup link sent to ${normalized} via Firebase Authentication.`,
            actionLink: null,
          };
        }
        this.logger.warn(`Firebase sendOobCode failed for ${normalized}: ${attempt.errorMessage}`);
      } catch (error) {
        this.logger.warn(`Firebase sendOobCode network error for ${normalized}: ${error instanceof Error ? error.message : 'unknown'}`);
      }
    }

    try {
      const fallbackLink = await this.generatePasswordResetLink(normalized, continueUrl);
      return {
        sent: false,
        detail: this.webApiKey
          ? 'Email dispatch could not be completed automatically. Share the secure setup link below or resend from the dashboard.'
          : 'FIREBASE_WEB_API_KEY is missing on the server; generated a one-time setup link instead.',
        actionLink: fallbackLink,
      };
    } catch (error) {
      this.logger.warn(`Fallback password setup link generation failed for ${normalized}: ${error instanceof Error ? error.message : 'unknown'}`);
      return {
        sent: false,
        detail: 'Unable to dispatch password setup email right now. Use Resend Setup Link after verifying Firebase Authentication.',
        actionLink: null,
      };
    }
  }

  private defaultActionUrl(): string | undefined {
    const origin =
      process.env.WEB_ORIGIN?.split(',')[0]?.trim() ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined);
    if (!origin) return undefined;
    try {
      const parsed = new URL(origin);
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host.endsWith('.firebaseapp.com') ||
        host.endsWith('.web.app') ||
        host.endsWith('.vercel.app')
      ) {
        return `${parsed.origin}/auth/action`;
      }
    } catch {
      return undefined;
    }
    return undefined;
  }

  async provisionPasswordSetupInvite(params: {
    userId: string;
    email: string;
    fullName: string;
    existingFirebaseUid?: string | null;
  }): Promise<{
    firebaseUid: string | null;
    email: string;
    emailSent: boolean;
    delivery: 'email_sent' | 'link_generated' | 'not_sent';
    detail: string;
    setupLink: string | null;
  }> {
    const normalizedEmail = params.email.trim().toLowerCase();
    if (!this.ensureInitialized()) {
      return {
        firebaseUid: params.existingFirebaseUid ?? null,
        email: normalizedEmail,
        emailSent: false,
        delivery: 'not_sent',
        detail: 'Firebase Authentication is not configured on the server.',
        setupLink: null,
      };
    }

    let firebaseUid = params.existingFirebaseUid ?? null;
    try {
      const ensured = await this.ensureFirebaseUser({
        userId: params.userId,
        email: normalizedEmail,
        fullName: params.fullName,
        existingFirebaseUid: params.existingFirebaseUid,
        emailVerified: false,
      });
      if (ensured) {
        firebaseUid = ensured.uid;
      }
    } catch (error) {
      this.logger.warn(
        `Failed to provision Firebase Auth account for ${normalizedEmail}: ${error instanceof Error ? error.message : 'unknown'}`,
      );
      return {
        firebaseUid,
        email: normalizedEmail,
        emailSent: false,
        delivery: 'not_sent',
        detail: 'Could not prepare Firebase Auth user for set-password email.',
        setupLink: null,
      };
    }

    const dispatch = await this.sendPasswordSetupEmail(normalizedEmail, this.defaultActionUrl());
    return {
      firebaseUid,
      email: normalizedEmail,
      emailSent: dispatch.sent,
      delivery: dispatch.sent ? 'email_sent' : dispatch.actionLink ? 'link_generated' : 'not_sent',
      detail: dispatch.detail,
      setupLink: dispatch.actionLink,
    };
  }

  async verifyEmailPasswordViaIdentityToolkit(
    email: string,
    password: string,
  ): Promise<{ localId: string; email: string } | null> {
    if (!this.webApiKey || !this.ensureInitialized()) return null;
    try {
      const res = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(this.webApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
            returnSecureToken: true,
          }),
        },
      );
      if (!res.ok) return null;
      const data = (await res.json()) as { localId?: string; email?: string };
      if (!data.localId) return null;
      return {
        localId: data.localId,
        email: (data.email ?? email).trim().toLowerCase(),
      };
    } catch {
      return null;
    }
  }

  async getAuthDirectoryStats(): Promise<{ configured: boolean; userCount: number; collectionsCount: number }> {
    const app = this.ensureInitialized();
    if (!app) return { configured: false, userCount: 0, collectionsCount: 0 };
    const list = await getAuth(app).listUsers(1000).catch(() => ({ users: [] }));
    const cols = await this.firestore().listCollections().catch(() => []);
    return { configured: true, userCount: list.users.length, collectionsCount: cols.length };
  }

  async getUserPreferences(userId: string): Promise<UserPreferencesDoc | null> {
    if (!this.ensureInitialized()) return null;
    const snap = await this.firestore().collection('user_preferences').doc(userId).get();
    if (!snap.exists) return null;
    const data = snap.data() as Record<string, unknown>;
    const rawUpdated = data.updatedAt;
    const updatedAt =
      rawUpdated instanceof Timestamp
        ? rawUpdated.toDate().toISOString()
        : typeof rawUpdated === 'string'
          ? rawUpdated
          : new Date().toISOString();
    return {
      reducedMotion: Boolean(data.reducedMotion),
      compactTables: Boolean(data.compactTables),
      notificationsEnabled: data.notificationsEnabled !== false,
      defaultStationId: typeof data.defaultStationId === 'string' ? data.defaultStationId : null,
      updatedAt,
    };
  }

  async upsertUserPreferences(userId: string, prefs: UserPreferencesDoc): Promise<void> {
    if (!this.ensureInitialized()) return;
    await this.firestore().collection('user_preferences').doc(userId).set(
      {
        reducedMotion: prefs.reducedMotion,
        compactTables: prefs.compactTables,
        notificationsEnabled: prefs.notificationsEnabled,
        defaultStationId: prefs.defaultStationId,
        updatedAt: Timestamp.fromDate(new Date(prefs.updatedAt)),
      },
      { merge: true },
    );
  }

  async publishStatusEvent(orgId: string, event: { type: string; actorId: string; detail: string }): Promise<boolean> {
    if (!this.ensureInitialized() || !this.databaseURL) return false;
    await this.rtdb().ref(`status_events/organizations/${orgId}`).push({
      ...event,
      createdAt: new Date().toISOString(),
    });
    return true;
  }

  async publishPresence(scopePath: string, userId: string, online: boolean): Promise<boolean> {
    if (!this.ensureInitialized() || !this.databaseURL) return false;
    await this.rtdb().ref(`presence/${scopePath}/${userId}`).set({
      online,
      updatedAt: new Date().toISOString(),
    });
    return true;
  }

  validateUploadRequest(contentType: string, sizeBytes: number): void {
    if (!ALLOWED_MIME_TYPES.has(contentType)) {
      throw new BadRequestException(`Unsupported file type "${contentType}". Allowed: PDF, PNG, JPEG, WEBP, CSV, XLSX, DOCX.`);
    }
    if (sizeBytes <= 0 || sizeBytes > 10 * 1024 * 1024) {
      throw new BadRequestException('File size must be between 1 byte and 10 MB.');
    }
  }

  async createSignedUploadUrl(objectPath: string, contentType: string): Promise<{ uploadUrl: string; bucketName: string }> {
    const bucket = this.storage().bucket(this.storageBucket);
    const file = bucket.file(objectPath);
    const [uploadUrl] = await file.getSignedUrl({
      version: 'v4',
      action: 'write',
      expires: Date.now() + 15 * 60 * 1000,
      contentType,
    });
    return { uploadUrl, bucketName: bucket.name };
  }

  async createSignedDownloadUrl(objectPath: string): Promise<string> {
    const bucket = this.storage().bucket(this.storageBucket);
    const file = bucket.file(objectPath);
    const [url] = await file.getSignedUrl({
      version: 'v4',
      action: 'read',
      expires: Date.now() + 10 * 60 * 1000,
    });
    return url;
  }

  async objectExists(objectPath: string): Promise<boolean> {
    const bucket = this.storage().bucket(this.storageBucket);
    const [exists] = await bucket.file(objectPath).exists();
    return exists;
  }

  async deleteObject(objectPath: string): Promise<void> {
    const bucket = this.storage().bucket(this.storageBucket);
    await bucket.file(objectPath).delete({ ignoreNotFound: true });
  }

  async probeHealth(): Promise<FirebaseProbeResult[]> {
    const app = this.ensureInitialized();
    if (!app) {
      const reason = this.initError
        ? `Initialization error: ${this.initError}`
        : 'Firebase credentials not configured (FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY)';
      return [
        { key: 'firebase-auth', label: 'Firebase Authentication', status: 'not_configured', configured: false, detail: reason },
        { key: 'firestore', label: 'Firebase Firestore', status: 'not_configured', configured: false, detail: reason },
        { key: 'firebase-rtdb', label: 'Firebase Realtime Database', status: 'not_configured', configured: false, detail: reason },
        { key: 'firebase-storage', label: 'Firebase Storage', status: 'not_configured', configured: false, detail: reason },
      ];
    }

    const [authProbe, firestoreProbe, rtdbProbe, storageProbe] = await Promise.all([
      this.runTimedProbe('firebase-auth', 'Firebase Authentication', async () => {
        await getAuth(app).listUsers(1);
        return 'Admin Auth directory reachable';
      }),
      this.runTimedProbe('firestore', 'Firebase Firestore', async () => {
        const db = this.firestoreDatabaseId && this.firestoreDatabaseId !== '(default)'
          ? getFirestore(app, this.firestoreDatabaseId)
          : getFirestore(app);
        const cols = await db.listCollections();
        const dbName = this.firestoreDatabaseId ?? '(default)';
        return `Connected to "${dbName}" (${cols.length} root collections)`;
      }),
      this.databaseURL
        ? this.runTimedProbe('firebase-rtdb', 'Firebase Realtime Database', async () => {
            const base = this.databaseURL!.replace(/\/+$/, '');
            const tokenResult = await app.options.credential?.getAccessToken();
            if (tokenResult?.access_token) {
              const response = await fetch(`${base}/presence.json?shallow=true`, {
                headers: { Authorization: `Bearer ${tokenResult.access_token}` },
                signal: AbortSignal.timeout(7000),
                cache: 'no-store',
              });
              if (!response.ok) {
                throw new Error(`RTDB responded with HTTP ${response.status}`);
              }
            } else {
              await getDatabase(app).ref('presence').limitToFirst(1).get();
            }
            return `Connected to ${this.databaseURL}`;
          })
        : Promise.resolve<FirebaseProbeResult>({
            key: 'firebase-rtdb',
            label: 'Firebase Realtime Database',
            status: 'not_configured',
            configured: false,
            detail: 'FIREBASE_DATABASE_URL is not configured',
          }),
      this.storageBucket
        ? this.runTimedProbe('firebase-storage', 'Firebase Storage', async () => {
            const [exists] = await getStorage(app).bucket(this.storageBucket).exists();
            if (!exists) throw new Error(`Bucket ${this.storageBucket} does not exist or is unreachable`);
            return `Bucket ${this.storageBucket} reachable`;
          })
        : Promise.resolve<FirebaseProbeResult>({
            key: 'firebase-storage',
            label: 'Firebase Storage',
            status: 'not_configured',
            configured: false,
            detail: 'FIREBASE_STORAGE_BUCKET is not configured',
          }),
    ]);

    return [authProbe, firestoreProbe, rtdbProbe, storageProbe];
  }

  private async runTimedProbe(key: string, label: string, fn: () => Promise<string>): Promise<FirebaseProbeResult> {
    const started = Date.now();
    try {
      const detail = await Promise.race([
        fn(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Probe timed out after 7000ms')), 7000)),
      ]);
      return { key, label, status: 'healthy', configured: true, latencyMs: Date.now() - started, detail };
    } catch (error) {
      return {
        key,
        label,
        status: 'unavailable',
        configured: true,
        latencyMs: Date.now() - started,
        detail: error instanceof Error ? error.message : 'Service probe failed',
      };
    }
  }
}
