import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import * as jwt from 'jsonwebtoken';
import { AuditService } from '../common/audit.service';
import { isDatabaseUnavailableError } from '../common/all-exceptions.filter';
import { RequestUser } from '../common/types';
import { DatabaseService } from '../database/database.service';
import { FirebaseService } from '../firebase/firebase.service';
import { UpdateMyProfileDto } from './auth.dto';

interface UserRow {
  id: string;
  email: string;
  full_name: string;
  password_hash: string;
  firebase_uid?: string | null;
  email_verified?: boolean;
  phone?: string | null;
  designation?: string | null;
  department?: string | null;
  mfa_enabled?: boolean;
  last_login_at?: string | null;
  platform_role: RequestUser['platformRole'];
  admin_category: string | null;
  admin_permissions: string[];
  token_version: number;
  is_active: boolean;
  must_change_password: boolean;
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(FirebaseService) private readonly firebase: FirebaseService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async login(email: string, password: string): Promise<{ accessToken: string; user: Record<string, unknown> }> {
    let result;
    try {
      result = await this.database.query<UserRow>(
        `SELECT id, email, full_name, password_hash, platform_role, admin_category, admin_permissions,
                token_version, is_active, must_change_password
         FROM users WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL`,
        [email.trim()],
      );
    } catch (error) {
      if (isDatabaseUnavailableError(error)) {
        throw new ServiceUnavailableException(
          'PostgreSQL database is offline on port 5432. Start PostgreSQL and retry.',
        );
      }
      throw error;
    }

    const user = result.rows[0];
    let passwordMatches = user ? await this.verifyPassword(user.password_hash, password) : false;

    if (user && user.is_active && !passwordMatches) {
      const firebaseVerified = await this.firebase
        .verifyEmailPasswordViaIdentityToolkit?.(user.email, password)
        .catch(() => null);
      if (firebaseVerified && firebaseVerified.email === user.email.toLowerCase()) {
        const syncedHash = await argon2.hash(password, { type: argon2.argon2id });
        await this.database
          .query(
            `UPDATE users SET
               password_hash = $2,
               firebase_uid = COALESCE(firebase_uid, $3),
               email_verified = TRUE,
               email_verified_at = COALESCE(email_verified_at, NOW()),
               must_change_password = FALSE,
               failed_login_count = 0,
               updated_at = NOW()
             WHERE id = $1`,
            [user.id, syncedHash, firebaseVerified.localId],
          )
          .catch(() => undefined);
        await this.audit
          .record(null, 'PASSWORD_SYNCED_FROM_FIREBASE', 'user', user.id, { email: user.email })
          .catch(() => undefined);
        user.must_change_password = false;
        passwordMatches = true;
      }
    }

    if (!user || !user.is_active || !passwordMatches) {
      if (user?.id) {
        await this.database
          .query('UPDATE users SET failed_login_count = COALESCE(failed_login_count, 0) + 1 WHERE id = $1', [user.id])
          .catch(() => undefined);
      }
      throw new UnauthorizedException('Email or password is incorrect.');
    }

    await this.database
      .query('UPDATE users SET failed_login_count = 0, last_login_at = NOW() WHERE id = $1', [user.id])
      .catch(() => undefined);

    const accessToken = this.signToken(user.id, user.token_version);
    const identity = await this.identity(user.id);
    return { accessToken, user: { ...identity, mustChangePassword: user.must_change_password } };
  }

  async loginWithFirebase(idToken: string): Promise<{ accessToken: string; user: Record<string, unknown> }> {
    let decoded;
    try {
      decoded = await this.firebase.verifyIdToken(idToken);
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        throw new ServiceUnavailableException('Authentication service is temporarily unavailable.');
      }
      throw new UnauthorizedException('Authentication token is invalid, expired, or revoked.');
    }

    const uid = decoded.uid;
    const email = decoded.email?.toLowerCase();
    const emailVerified = decoded.email_verified === true;
    const signInProvider = decoded.firebase?.sign_in_provider ?? '';

    let user: UserRow | undefined;
    try {
      let result = await this.database.query<UserRow>(
        `SELECT id, email, full_name, password_hash, firebase_uid, platform_role, admin_category, admin_permissions,
                token_version, is_active, must_change_password
         FROM users WHERE firebase_uid = $1 AND deleted_at IS NULL`,
        [uid],
      );
      user = result.rows[0];

      if (!user && email) {
        if (!emailVerified) {
          throw new ForbiddenException('Verify your email address before linking your FUELVERSE account.');
        }
        result = await this.database.query<UserRow>(
          `SELECT id, email, full_name, password_hash, firebase_uid, platform_role, admin_category, admin_permissions,
                  token_version, is_active, must_change_password
           FROM users WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL`,
          [email],
        );
        user = result.rows[0];
        if (user) {
          if (user.firebase_uid && user.firebase_uid !== uid) {
            const canRelinkVerifiedGoogle =
              emailVerified && (signInProvider === 'google.com' || user.firebase_uid === user.id);
            if (!canRelinkVerifiedGoogle) {
              throw new ForbiddenException('This FUELVERSE account is already linked to a different identity.');
            }
            const collision = await this.database.query<{ id: string }>(
              'SELECT id FROM users WHERE firebase_uid = $1 AND id <> $2 AND deleted_at IS NULL',
              [uid, user.id],
            );
            if (collision.rowCount) {
              throw new ForbiddenException('This Google identity is already linked to another FUELVERSE account.');
            }
            await this.database.query(
              'UPDATE users SET firebase_uid = $2, updated_at = NOW() WHERE id = $1',
              [user.id, uid],
            );
            await this.audit
              .record(null, 'FIREBASE_UID_RELINKED', 'user', user.id, {
                previousFirebaseUid: user.firebase_uid,
                firebaseUid: uid,
                provider: signInProvider || 'firebase',
                email,
              })
              .catch(() => undefined);
          } else if (!user.firebase_uid) {
            await this.database.query(
              'UPDATE users SET firebase_uid = $2, updated_at = NOW() WHERE id = $1 AND firebase_uid IS NULL',
              [user.id, uid],
            );
            await this.audit.record(null, 'FIREBASE_UID_LINKED', 'user', user.id, { firebaseUid: uid, email }).catch(() => undefined);
          }
        }
      }
    } catch (error) {
      if (isDatabaseUnavailableError(error)) {
        throw new ServiceUnavailableException(
          'PostgreSQL database is offline on port 5432. Start PostgreSQL and retry.',
        );
      }
      throw error;
    }

    if (!user) {
      throw new ForbiddenException(
        'No provisioned FUELVERSE account matches this identity. Accounts must be provisioned by an administrator.',
      );
    }
    if (!user.is_active) {
      throw new UnauthorizedException('This FUELVERSE account is suspended or inactive.');
    }

    if (emailVerified) {
      await this.database
        .query(
          `UPDATE users SET email_verified = TRUE, email_verified_at = COALESCE(email_verified_at, NOW()),
           last_login_at = NOW(), failed_login_count = 0, must_change_password = FALSE WHERE id = $1`,
          [user.id],
        )
        .catch(() => undefined);
    }

    const accessToken = this.signToken(user.id, user.token_version);
    const identity = await this.identity(user.id);
    return { accessToken, user: { ...identity, mustChangePassword: false } };
  }

  async firebaseSessionToken(user: RequestUser) {
    const status = this.firebase.getStatus();
    if (!status.configured) {
      return {
        configured: false,
        authConfigured: false,
        firestoreConfigured: false,
        rtdbConfigured: false,
        storageConfigured: false,
      };
    }

    let scopedOrgIds: string[] = [];
    if (user.platformRole === 'ADMIN') {
      const scopes = await this.database.query<{ organization_id: string }>(
        'SELECT DISTINCT organization_id FROM admin_scopes WHERE admin_user_id = $1',
        [user.id],
      );
      scopedOrgIds = scopes.rows.map((row) => row.organization_id);
    }

    const userRow = await this.database
      .query<{ firebase_uid: string | null; email_verified: boolean }>(
        'SELECT firebase_uid, COALESCE(email_verified, FALSE) AS email_verified FROM users WHERE id = $1',
        [user.id],
      )
      .catch(() => ({ rows: [] as Array<{ firebase_uid: string | null; email_verified: boolean }> }));
    let firebaseUid = userRow.rows[0]?.firebase_uid ?? null;

    if (!firebaseUid) {
      const ensured = await this.firebase
        .ensureFirebaseUser({
          userId: user.id,
          email: user.email,
          fullName: user.fullName,
          emailVerified: userRow.rows[0]?.email_verified ?? false,
        })
        .catch(() => null);
      if (ensured) {
        firebaseUid = ensured.uid;
        await this.database
          .query('UPDATE users SET firebase_uid = COALESCE(firebase_uid, $2), updated_at = NOW() WHERE id = $1', [user.id, ensured.uid])
          .catch(() => undefined);
      }
    }

    const customToken = await this.firebase.createCustomToken(user, scopedOrgIds, firebaseUid);
    return {
      configured: true,
      authConfigured: status.authConfigured,
      firestoreConfigured: status.firestoreConfigured,
      rtdbConfigured: status.rtdbConfigured,
      storageConfigured: status.storageConfigured,
      customToken,
      firebaseUid: firebaseUid ?? user.id,
      projectId: status.projectId,
      databaseURL: status.databaseURL,
      storageBucket: status.storageBucket,
      firestoreDatabaseId: status.firestoreDatabaseId,
    };
  }

  async prepareFirebaseAccount(user: RequestUser) {
    const status = this.firebase.getStatus();
    if (!status.configured) {
      throw new ServiceUnavailableException('Email verification service is not configured on the server.');
    }

    const rowResult = await this.database.query<{
      id: string;
      email: string;
      full_name: string;
      firebase_uid: string | null;
      email_verified: boolean;
    }>(
      `SELECT id, email, full_name, firebase_uid, COALESCE(email_verified, FALSE) AS email_verified
       FROM users WHERE id = $1 AND deleted_at IS NULL`,
      [user.id],
    );
    const row = rowResult.rows[0];
    if (!row) throw new UnauthorizedException('Account not found.');

    const ensured = await this.firebase.ensureFirebaseUser({
      userId: row.id,
      email: row.email,
      fullName: row.full_name,
      existingFirebaseUid: row.firebase_uid,
      emailVerified: row.email_verified,
    });
    if (!ensured) {
      throw new ServiceUnavailableException('Unable to initialize verification profile.');
    }

    if (row.firebase_uid !== ensured.uid || (ensured.emailVerified && !row.email_verified)) {
      await this.database.query(
        `UPDATE users SET firebase_uid = COALESCE(firebase_uid, $2),
         email_verified = CASE WHEN $3 THEN TRUE ELSE email_verified END,
         email_verified_at = CASE WHEN $3 AND email_verified_at IS NULL THEN NOW() ELSE email_verified_at END,
         updated_at = NOW()
         WHERE id = $1`,
        [row.id, ensured.uid, ensured.emailVerified],
      );
    }

    const customToken = await this.firebase.createCustomToken(user, [], ensured.uid);
    return {
      configured: true,
      firebaseUid: ensured.uid,
      email: ensured.email,
      emailVerified: ensured.emailVerified,
      customToken,
    };
  }

  async prepareFirebaseReset(email: string) {
    const status = this.firebase.getStatus();
    const normalized = email.trim().toLowerCase();
    if (status.configured) {
      const result = await this.database
        .query<{ id: string; email: string; full_name: string; firebase_uid: string | null; is_active: boolean }>(
          `SELECT id, email, full_name, firebase_uid, is_active FROM users WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL`,
          [normalized],
        )
        .catch(() => ({ rows: [] as Array<{ id: string; email: string; full_name: string; firebase_uid: string | null; is_active: boolean }> }));
      const row = result.rows[0];
      if (row && row.is_active) {
        const ensured = await this.firebase
          .ensureFirebaseUser({
            userId: row.id,
            email: row.email,
            fullName: row.full_name,
            existingFirebaseUid: row.firebase_uid,
          })
          .catch(() => null);
        if (ensured && !row.firebase_uid) {
          await this.database
            .query('UPDATE users SET firebase_uid = $2, updated_at = NOW() WHERE id = $1 AND firebase_uid IS NULL', [row.id, ensured.uid])
            .catch(() => undefined);
        }
        await this.audit.record(null, 'PASSWORD_RESET_PREPARED', 'user', row.id, { email: normalized, channel: 'firebase' }).catch(() => undefined);
      }
    }
    return { ok: true, firebaseConfigured: status.configured };
  }

  async requestEmailChange(user: RequestUser, newEmail: string) {
    const normalized = newEmail.trim().toLowerCase();
    if (normalized === user.email.toLowerCase()) {
      throw new BadRequestException('New email address must be different from your current email.');
    }
    const duplicate = await this.database.query<{ id: string }>(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2 AND deleted_at IS NULL',
      [normalized, user.id],
    );
    if (duplicate.rowCount) {
      throw new ConflictException('Another active FUELVERSE account already uses this email address.');
    }

    const prepared = await this.prepareFirebaseAccount(user);
    await this.audit.record(user, 'EMAIL_CHANGE_REQUESTED', 'user', user.id, {
      currentEmail: user.email,
      requestedEmail: normalized,
    });
    return {
      ok: true,
      currentEmail: user.email,
      newEmail: normalized,
      ...prepared,
    };
  }

  async syncFirebaseProfile(user: RequestUser, idToken: string) {
    const decoded = await this.firebase.verifyIdToken(idToken);
    const currentRow = await this.database.query<{ id: string; email: string; firebase_uid: string | null; email_verified: boolean }>(
      `SELECT id, email, firebase_uid, COALESCE(email_verified, FALSE) AS email_verified
       FROM users WHERE id = $1 AND deleted_at IS NULL`,
      [user.id],
    );
    const row = currentRow.rows[0];
    if (!row) throw new UnauthorizedException('Account not found.');

    if (row.firebase_uid && row.firebase_uid !== decoded.uid) {
      throw new ForbiddenException('The verification token belongs to a different account.');
    }

    const tokenEmail = decoded.email?.trim().toLowerCase();
    const tokenVerified = decoded.email_verified === true;
    let emailChanged = false;

    if (tokenEmail && tokenVerified && tokenEmail !== row.email.toLowerCase()) {
      const conflict = await this.database.query<{ id: string }>(
        'SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2 AND deleted_at IS NULL',
        [tokenEmail, user.id],
      );
      if (conflict.rowCount) {
        throw new ConflictException('Cannot sync email: another FUELVERSE user already holds this email.');
      }
      await this.database.query(
        `UPDATE users SET email = $2, firebase_uid = COALESCE(firebase_uid, $3),
         email_verified = TRUE, email_verified_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [user.id, tokenEmail, decoded.uid],
      );
      emailChanged = true;
      await this.audit.record(user, 'EMAIL_CHANGED', 'user', user.id, {
        previousEmail: row.email,
        newEmail: tokenEmail,
        via: 'firebase_verification',
      });
    } else {
      await this.database.query(
        `UPDATE users SET firebase_uid = COALESCE(firebase_uid, $2),
         email_verified = CASE WHEN $3 THEN TRUE ELSE email_verified END,
         email_verified_at = CASE WHEN $3 AND email_verified_at IS NULL THEN NOW() ELSE email_verified_at END,
         updated_at = NOW()
         WHERE id = $1`,
        [user.id, decoded.uid, tokenVerified],
      );
      if (tokenVerified && !row.email_verified) {
        await this.audit.record(user, 'EMAIL_VERIFIED', 'user', user.id, {
          email: row.email,
          via: 'firebase_auth',
        });
      }
    }

    const updatedIdentity = await this.identity(user.id);
    return { emailChanged, user: updatedIdentity };
  }

  async updateProfile(user: RequestUser, dto: UpdateMyProfileDto) {
    await this.database.query(
      `UPDATE users SET
         full_name = COALESCE($2, full_name),
         phone = COALESCE($3, phone),
         designation = COALESCE($4, designation),
         department = COALESCE($5, department),
         updated_at = NOW()
       WHERE id = $1 AND deleted_at IS NULL`,
      [
        user.id,
        dto.fullName?.trim() ?? null,
        dto.phone?.trim() ?? null,
        dto.designation?.trim() ?? null,
        dto.department?.trim() ?? null,
      ],
    );
    await this.audit.record(user, 'PROFILE_UPDATED', 'user', user.id, {
      fields: Object.keys(dto),
    });
    return this.identity(user.id);
  }

  async identity(userId: string): Promise<Record<string, unknown>> {
    let userResult;
    try {
      userResult = await this.database.query<UserRow>(
        `SELECT id, email, full_name, password_hash, firebase_uid, COALESCE(email_verified, FALSE) AS email_verified,
                phone, designation, department, COALESCE(mfa_enabled, FALSE) AS mfa_enabled, last_login_at,
                platform_role, admin_category, admin_permissions, token_version, is_active, must_change_password
         FROM users WHERE id = $1 AND deleted_at IS NULL`,
        [userId],
      );
    } catch (error) {
      if (isDatabaseUnavailableError(error)) {
        throw new ServiceUnavailableException(
          'PostgreSQL database is offline on port 5432. Start PostgreSQL and retry.',
        );
      }
      try {
        userResult = await this.database.query<UserRow>(
          `SELECT id, email, full_name, password_hash, firebase_uid, platform_role, admin_category, admin_permissions,
                  token_version, is_active, must_change_password
           FROM users WHERE id = $1 AND deleted_at IS NULL`,
          [userId],
        );
      } catch (fallbackError) {
        if (isDatabaseUnavailableError(fallbackError)) {
          throw new ServiceUnavailableException('Authentication service is temporarily unavailable. Please try again shortly.');
        }
        userResult = await this.database.query<UserRow>(
          `SELECT id, email, full_name, password_hash, platform_role, admin_category, admin_permissions,
                  token_version, is_active, must_change_password
           FROM users WHERE id = $1 AND deleted_at IS NULL`,
          [userId],
        );
      }
    }
    const user = userResult.rows[0];
    if (!user || !user.is_active) throw new UnauthorizedException('Account is not active.');
    const memberships = await this.database.query(
      `SELECT m.organization_id AS "organizationId", o.name AS "organizationName", m.role
       FROM organization_memberships m
       JOIN organizations o ON o.id = m.organization_id
       WHERE m.user_id = $1 AND m.is_active = TRUE AND o.deleted_at IS NULL AND o.status = 'ACTIVE'`,
      [userId],
    );
    return {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      firebaseLinked: Boolean(user.firebase_uid),
      emailVerified: Boolean(user.email_verified),
      phone: user.phone ?? null,
      designation: user.designation ?? null,
      department: user.department ?? null,
      mfaEnabled: Boolean(user.mfa_enabled),
      lastLoginAt: user.last_login_at ?? null,
      platformRole: user.platform_role,
      adminCategory: user.admin_category,
      adminPermissions: user.admin_permissions ?? [],
      memberships: memberships.rows,
      mustChangePassword: user.must_change_password,
    };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    if (currentPassword === newPassword) throw new BadRequestException('Choose a password different from the current password.');
    const result = await this.database.query<{ password_hash: string; firebase_uid: string | null }>(
      'SELECT password_hash, firebase_uid FROM users WHERE id = $1 AND deleted_at IS NULL AND is_active = TRUE',
      [userId],
    );
    const row = result.rows[0];
    if (!row || !(await this.verifyPassword(row.password_hash, currentPassword))) {
      throw new UnauthorizedException('Current password is incorrect.');
    }
    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await this.database.query(
      `UPDATE users SET password_hash = $2, must_change_password = FALSE,
       token_version = token_version + 1, updated_at = NOW() WHERE id = $1`,
      [userId, passwordHash],
    );
    if (row.firebase_uid) {
      await this.firebase.syncFirebasePassword(row.firebase_uid, newPassword);
    }
  }

  async completePasswordSetup(idToken: string, newPassword: string) {
    let decoded;
    try {
      decoded = await this.firebase.verifyIdToken(idToken);
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        throw new ServiceUnavailableException('Authentication service is temporarily unavailable.');
      }
      throw new UnauthorizedException('Password setup verification token is invalid or expired.');
    }

    const uid = decoded.uid;
    const email = decoded.email?.trim().toLowerCase();
    const res = await this.database.query<{
      id: string;
      email: string;
      firebase_uid: string | null;
      is_active: boolean;
    }>(
      `SELECT id, email, firebase_uid, is_active FROM users
       WHERE (firebase_uid = $1 OR ($2::text IS NOT NULL AND LOWER(email) = LOWER($2))) AND deleted_at IS NULL
       LIMIT 1`,
      [uid, email ?? null],
    );
    const user = res.rows[0];
    if (!user) {
      throw new UnauthorizedException('No FUELVERSE account matches this password setup request.');
    }
    if (!user.is_active) {
      throw new UnauthorizedException('This FUELVERSE account is suspended or inactive.');
    }

    const nextHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await this.database.query(
      `UPDATE users SET
         password_hash = $2,
         firebase_uid = COALESCE(firebase_uid, $3),
         email_verified = TRUE,
         email_verified_at = COALESCE(email_verified_at, NOW()),
         must_change_password = FALSE,
         failed_login_count = 0,
         updated_at = NOW()
       WHERE id = $1`,
      [user.id, nextHash, uid],
    );
    await this.audit.record(null, 'PASSWORD_SETUP_COMPLETED', 'user', user.id, {
      email: user.email,
      channel: 'firebase_email_link',
    });
    return { ok: true, email: user.email };
  }

  private async verifyPassword(hash: string | null | undefined, password: string): Promise<boolean> {
    if (!hash || typeof hash !== 'string' || !hash.startsWith('$argon2')) {
      return false;
    }
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  private signToken(userId: string, tokenVersion: number): string {
    return jwt.sign(
      { sub: userId, ver: tokenVersion },
      this.secret(),
      { algorithm: 'HS256', expiresIn: 8 * 60 * 60, issuer: 'fuelverse-api', audience: 'fuelverse-web' },
    );
  }

  private secret(): string {
    const value = process.env.JWT_SECRET;
    if (!value || value.length < 32) throw new Error('JWT_SECRET must be configured with at least 32 characters.');
    return value;
  }
}
