import { ConflictException, Inject, Injectable, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { DatabaseService } from '../database/database.service';
import { AuditService } from '../common/audit.service';
import { FirebaseService } from '../firebase/firebase.service';
import { RequestUser } from '../common/types';
import { CreateAdminDto, UpdateAdminDto } from './admins.dto';

function unexposedInitialPassword(): string {
  return randomBytes(32).toString('base64url');
}

@Injectable()
export class AdminsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Optional() @Inject(FirebaseService) private readonly firebase?: FirebaseService,
  ) {}

  async list(includeDeleted = false) {
    const result = await this.database.query(
      `SELECT u.id, u.email, u.full_name AS "fullName", u.admin_category AS category,
              u.is_active AS "isActive", u.admin_permissions AS permissions, u.created_at AS "createdAt", u.deleted_at AS "deletedAt",
              COALESCE(array_agg(DISTINCT s.organization_id) FILTER (WHERE s.organization_id IS NOT NULL AND s.station_id IS NULL), ARRAY[]::uuid[]) AS "organizationIds",
              COALESCE(array_agg(DISTINCT s.station_id) FILTER (WHERE s.station_id IS NOT NULL), ARRAY[]::uuid[]) AS "stationIds",
              COUNT(DISTINCT s.id)::int AS "scopeCount"
       FROM users u LEFT JOIN admin_scopes s ON s.admin_user_id = u.id
       WHERE u.platform_role = 'ADMIN' AND ($1::boolean = TRUE OR u.deleted_at IS NULL)
       GROUP BY u.id ORDER BY u.created_at DESC`,
      [includeDeleted],
    );
    return result.rows;
  }

  async create(dto: CreateAdminDto, actor: RequestUser) {
    const passwordHash = await argon2.hash(unexposedInitialPassword(), { type: argon2.argon2id });
    const organizationIds = dto.organizationIds ?? [];
    const stationIds = dto.stationIds ?? [];
    try {
      const created = await this.database.transaction(async (client) => {
        if (organizationIds.length) {
          const scopes = await client.query<{ id: string }>(
            `SELECT id FROM organizations WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`, [organizationIds],
          );
          if (scopes.rowCount !== organizationIds.length) throw new BadRequestException('One or more selected organisations do not exist.');
        }

        let stationRows: Array<{ id: string; organization_id: string }> = [];
        if (stationIds.length) {
          const stResult = await client.query<{ id: string; organization_id: string }>(
            `SELECT s.id, s.organization_id FROM stations s
             JOIN organizations o ON o.id = s.organization_id
             WHERE s.id = ANY($1::uuid[]) AND s.deleted_at IS NULL AND o.deleted_at IS NULL`,
            [stationIds],
          );
          if (stResult.rowCount !== stationIds.length) throw new BadRequestException('One or more selected stations do not exist.');
          stationRows = stResult.rows;
        }

        const userResult = await client.query<{ id: string }>(
          `INSERT INTO users (email, full_name, password_hash, platform_role, admin_category, admin_permissions, must_change_password)
           VALUES (LOWER($1), $2, $3, 'ADMIN', $4, $5::jsonb, TRUE) RETURNING id`,
          [dto.email, dto.fullName.trim(), passwordHash, dto.category?.trim() || 'Operations Admin', JSON.stringify(dto.permissions ?? ['dashboard.read', 'organizations.read'])],
        );
        const adminId = userResult.rows[0].id;
        for (const organizationId of organizationIds) {
          await client.query(
            'INSERT INTO admin_scopes (admin_user_id, organization_id) VALUES ($1, $2)',
            [adminId, organizationId],
          );
        }
        for (const st of stationRows) {
          await client.query(
            'INSERT INTO admin_scopes (admin_user_id, organization_id, station_id) VALUES ($1, $2, $3)',
            [adminId, st.organization_id, st.id],
          );
        }
        await client.query(
          `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
           VALUES ($1, 'ADMIN_CREATED', 'user', $2, $3::jsonb)`,
          [actor.id, adminId, JSON.stringify({ email: dto.email.toLowerCase(), organizationIds, stationIds })],
        );
        return adminId;
      });

      const invite = this.firebase
        ? await this.firebase.provisionPasswordSetupInvite({
            userId: created,
            email: dto.email,
            fullName: dto.fullName.trim(),
          })
        : {
            firebaseUid: null,
            email: dto.email.toLowerCase(),
            emailSent: false,
            delivery: 'not_sent' as const,
            detail: 'Email invitation service is not configured.',
            setupLink: null,
          };

      if (invite.firebaseUid) {
        await this.database
          .query('UPDATE users SET firebase_uid = COALESCE(firebase_uid, $2), updated_at = NOW() WHERE id = $1', [created, invite.firebaseUid])
          .catch(() => undefined);
      }

      return {
        admin: {
          id: created,
          email: dto.email.toLowerCase(),
          fullName: dto.fullName,
          category: dto.category ?? 'Operations Admin',
          permissions: dto.permissions ?? ['dashboard.read', 'organizations.read'],
          isActive: true,
          organizationIds,
          stationIds,
        },
        invitation: {
          email: invite.email,
          emailSent: invite.emailSent,
          mustChangePassword: true,
          delivery: invite.delivery,
          detail: invite.detail,
          setupLink: invite.setupLink,
        },
      };
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException('An account with this email already exists.');
      throw error;
    }
  }

  async update(id: string, dto: UpdateAdminDto, actor: RequestUser) {
    const organizationIds = dto.organizationIds;
    const stationIds = dto.stationIds;
    try {
      const updated = await this.database.transaction(async (client) => {
        const existing = await client.query<{ id: string }>(
          `SELECT id FROM users WHERE id = $1 AND platform_role = 'ADMIN' AND deleted_at IS NULL FOR UPDATE`, [id],
        );
        if (!existing.rowCount) throw new NotFoundException('Admin account not found.');

        if (organizationIds !== undefined || stationIds !== undefined) {
          const currentScopes = await client.query<{ organization_id: string; station_id: string | null }>(
            'SELECT organization_id, station_id FROM admin_scopes WHERE admin_user_id = $1',
            [id],
          );
          const nextOrgIds = organizationIds ?? currentScopes.rows.filter((r) => !r.station_id).map((r) => r.organization_id);
          const nextStationIds = stationIds ?? currentScopes.rows.filter((r) => Boolean(r.station_id)).map((r) => r.station_id as string);

          if (nextOrgIds.length) {
            const scopes = await client.query<{ id: string }>(
              `SELECT id FROM organizations WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`, [nextOrgIds],
            );
            if (scopes.rowCount !== nextOrgIds.length) throw new BadRequestException('One or more selected organisations do not exist.');
          }
          let stationRows: Array<{ id: string; organization_id: string }> = [];
          if (nextStationIds.length) {
            const stResult = await client.query<{ id: string; organization_id: string }>(
              `SELECT s.id, s.organization_id FROM stations s
               JOIN organizations o ON o.id = s.organization_id
               WHERE s.id = ANY($1::uuid[]) AND s.deleted_at IS NULL AND o.deleted_at IS NULL`,
              [nextStationIds],
            );
            if (stResult.rowCount !== nextStationIds.length) throw new BadRequestException('One or more selected stations do not exist.');
            stationRows = stResult.rows;
          }

          await client.query('DELETE FROM admin_scopes WHERE admin_user_id = $1', [id]);
          for (const organizationId of nextOrgIds) {
            await client.query('INSERT INTO admin_scopes (admin_user_id, organization_id) VALUES ($1, $2)', [id, organizationId]);
          }
          for (const st of stationRows) {
            await client.query('INSERT INTO admin_scopes (admin_user_id, organization_id, station_id) VALUES ($1, $2, $3)', [id, st.organization_id, st.id]);
          }
        }

        const result = await client.query(
          `UPDATE users SET full_name = COALESCE($2, full_name),
             admin_category = COALESCE($3, admin_category),
             is_active = COALESCE($4, is_active),
             admin_permissions = COALESCE($5::jsonb, admin_permissions),
             token_version = CASE WHEN $4 = FALSE THEN token_version + 1 ELSE token_version END,
             updated_at = NOW()
           WHERE id = $1 RETURNING id, email, full_name AS "fullName", admin_category AS category, is_active AS "isActive"`,
          [id, dto.fullName?.trim() ?? null, dto.category?.trim() ?? null, dto.isActive ?? null, dto.permissions === undefined ? null : JSON.stringify(dto.permissions)],
        );
        await client.query(
          `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
           VALUES ($1, 'ADMIN_UPDATED', 'user', $2, $3::jsonb)`,
          [actor.id, id, JSON.stringify(dto)],
        );
        return result.rows[0];
      });
      return updated;
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException('Admin scope already exists.');
      throw error;
    }
  }

  async softDelete(id: string, actor: RequestUser) {
    const result = await this.database.query(
      `UPDATE users SET deleted_at = NOW(), is_active = FALSE, token_version = token_version + 1, updated_at = NOW()
       WHERE id = $1 AND platform_role = 'ADMIN' AND deleted_at IS NULL RETURNING id`, [id],
    );
    if (!result.rowCount) throw new NotFoundException('Admin account not found.');
    await this.audit.record(actor, 'ADMIN_SOFT_DELETED', 'user', id);
    return { success: true };
  }

  async restore(id: string, actor: RequestUser) {
    const result = await this.database.query(
      `UPDATE users SET deleted_at = NULL, is_active = TRUE, token_version = token_version + 1, updated_at = NOW()
       WHERE id = $1 AND platform_role = 'ADMIN' AND deleted_at IS NOT NULL
       RETURNING id, email, full_name AS "fullName", admin_category AS category, is_active AS "isActive"`, [id],
    );
    if (!result.rowCount) throw new NotFoundException('Deleted Admin account not found.');
    await this.audit.record(actor, 'ADMIN_RESTORED', 'user', id);
    return result.rows[0];
  }

  async resetPassword(id: string, actor: RequestUser) {
    const hash = await argon2.hash(unexposedInitialPassword(), { type: argon2.argon2id });
    const result = await this.database.query<{
      id: string;
      email: string;
      full_name: string;
      firebase_uid: string | null;
    }>(
      `UPDATE users SET password_hash = $2, must_change_password = TRUE,
       token_version = token_version + 1, updated_at = NOW()
       WHERE id = $1 AND platform_role = 'ADMIN' AND deleted_at IS NULL
       RETURNING id, email, full_name, firebase_uid`,
      [id, hash],
    );
    if (!result.rowCount) throw new NotFoundException('Admin account not found.');
    const row = result.rows[0];
    const invite = this.firebase
      ? await this.firebase.provisionPasswordSetupInvite({
          userId: row.id,
          email: row.email,
          fullName: row.full_name,
          existingFirebaseUid: row.firebase_uid,
        })
      : {
          firebaseUid: row.firebase_uid,
          email: row.email,
          emailSent: false,
          delivery: 'not_sent' as const,
          detail: 'Email setup service is not configured.',
          setupLink: null,
        };
    if (invite.firebaseUid && !row.firebase_uid) {
      await this.database
        .query('UPDATE users SET firebase_uid = COALESCE(firebase_uid, $2), updated_at = NOW() WHERE id = $1', [row.id, invite.firebaseUid])
        .catch(() => undefined);
    }
    await this.audit.record(actor, 'ADMIN_PASSWORD_RESET', 'user', id, { delivery: invite.delivery });
    return {
      email: invite.email,
      emailSent: invite.emailSent,
      mustChangePassword: true,
      delivery: invite.delivery,
      detail: invite.detail,
      setupLink: invite.setupLink,
    };
  }
}
