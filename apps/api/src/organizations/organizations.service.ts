import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { DatabaseService } from '../database/database.service';
import { AuditService } from '../common/audit.service';
import { FirebaseService } from '../firebase/firebase.service';
import { RequestUser } from '../common/types';
import { CreateOrganizationDto, CreateStationDto, UpdateOrganizationDto, UpdateStationDto } from './organizations.dto';

function unexposedInitialPassword(): string {
  return randomBytes(32).toString('base64url');
}

@Injectable()
export class OrganizationsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Optional() @Inject(FirebaseService) private readonly firebase?: FirebaseService,
  ) {}

  async list(includeDeleted = false) {
    const result = await this.database.query(
      `SELECT o.id, o.name, o.slug, o.status, o.primary_contact_name AS "primaryContactName",
              o.primary_contact_email AS "primaryContactEmail", o.legal_name AS "legalName",
              o.gstin, o.owner_phone AS "ownerPhone", o.state, o.city,
              COALESCE(o.verification_status, 'VERIFIED') AS "verificationStatus",
              o.created_at AS "createdAt", o.deleted_at AS "deletedAt",
              (SELECT COUNT(*)::int FROM stations s WHERE s.organization_id = o.id AND s.deleted_at IS NULL) AS "stationCount",
              (SELECT COUNT(*)::int FROM organization_memberships m WHERE m.organization_id = o.id AND m.is_active = TRUE) AS "memberCount"
       FROM organizations o WHERE ($1::boolean = TRUE OR o.deleted_at IS NULL) ORDER BY o.created_at DESC`,
      [includeDeleted],
    );
    return result.rows;
  }

  async listAllActiveStations() {
    const result = await this.database.query(
      `SELECT s.id, s.organization_id AS "organizationId", o.name AS "organizationName", s.name, s.code, s.status
       FROM stations s
       JOIN organizations o ON o.id = s.organization_id
       WHERE s.deleted_at IS NULL AND o.deleted_at IS NULL
       ORDER BY o.name, s.name`,
    );
    return result.rows;
  }

  async listStations(organizationId: string, user: RequestUser) {
    if (user.platformRole !== 'SUPER_ADMIN') {
      if (user.platformRole === 'ADMIN') {
        if (!user.adminPermissions.includes('stations.read') && !user.adminPermissions.includes('organizations.read')) {
          throw new ForbiddenException('Admin lacks stations.read permission.');
        }
        const scope = await this.database.query(
          `SELECT id FROM admin_scopes WHERE admin_user_id = $1 AND organization_id = $2`,
          [user.id, organizationId],
        );
        if (!scope.rowCount) throw new ForbiddenException('Organisation is outside your Admin scope.');
      } else if (!user.memberships.some((m) => m.organizationId === organizationId)) {
        throw new ForbiddenException('Organisation is outside your active membership.');
      }
    }

    const result = await this.database.query(
      `SELECT id, organization_id AS "organizationId", name, code, address, status, created_at AS "createdAt"
       FROM stations
       WHERE organization_id = $1 AND deleted_at IS NULL
       ORDER BY created_at ASC`,
      [organizationId],
    );
    return result.rows;
  }

  async createStation(organizationId: string, dto: CreateStationDto, actor: RequestUser) {
    const org = await this.database.query<{ id: string }>(
      'SELECT id FROM organizations WHERE id = $1 AND deleted_at IS NULL',
      [organizationId],
    );
    if (!org.rowCount) throw new NotFoundException('Organisation not found.');

    try {
      const result = await this.database.query(
        `INSERT INTO stations (organization_id, name, code, address)
         VALUES ($1, $2, $3, $4)
         RETURNING id, organization_id AS "organizationId", name, code, address, status, created_at AS "createdAt"`,
        [organizationId, dto.name.trim(), dto.code.trim().toUpperCase(), dto.address?.trim() ?? null],
      );
      await this.audit.record(actor, 'STATION_CREATED', 'station', result.rows[0].id, {
        organizationId,
        code: dto.code.trim().toUpperCase(),
      });
      return result.rows[0];
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('A station with this code already exists in this organisation.');
      }
      throw error;
    }
  }

  async updateStation(organizationId: string, stationId: string, dto: UpdateStationDto, actor: RequestUser) {
    const result = await this.database.query(
      `UPDATE stations SET
         name = COALESCE($3, name),
         address = COALESCE($4, address),
         status = COALESCE($5, status),
         updated_at = NOW()
       WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
       RETURNING id, organization_id AS "organizationId", name, code, address, status, updated_at AS "updatedAt"`,
      [stationId, organizationId, dto.name?.trim() ?? null, dto.address?.trim() ?? null, dto.status ?? null],
    );
    if (!result.rowCount) throw new NotFoundException('Station not found in this organisation.');
    await this.audit.record(actor, 'STATION_UPDATED', 'station', stationId, dto as unknown as Record<string, unknown>);
    return result.rows[0];
  }

  async create(dto: CreateOrganizationDto, actor: RequestUser) {
    const passwordHash = await argon2.hash(unexposedInitialPassword(), { type: argon2.argon2id });
    try {
      const created = await this.database.transaction(async (client) => {
        const orgResult = await client.query<{ id: string; name: string; slug: string; status: string }>(
          `INSERT INTO organizations (name, slug, primary_contact_name, primary_contact_email, legal_name, gstin, owner_phone, state, city)
           VALUES ($1, $2, $3, LOWER($4), $5, $6, $7, $8, $9) RETURNING id, name, slug, status`,
          [
            dto.name.trim(),
            dto.slug.toLowerCase(),
            dto.ownerFullName.trim(),
            dto.ownerEmail.toLowerCase(),
            dto.legalName?.trim() ?? null,
            dto.gstin?.trim() ?? null,
            dto.ownerPhone?.trim() ?? null,
            dto.state?.trim() ?? null,
            dto.city?.trim() ?? null,
          ],
        );
        const organization = orgResult.rows[0];
        const ownerResult = await client.query<{ id: string }>(
          `INSERT INTO users (email, full_name, password_hash, must_change_password)
           VALUES (LOWER($1), $2, $3, TRUE) RETURNING id`,
          [dto.ownerEmail, dto.ownerFullName.trim(), passwordHash],
        );
        await client.query(
          `INSERT INTO organization_memberships (user_id, organization_id, role)
           VALUES ($1, $2, 'OWNER')`,
          [ownerResult.rows[0].id, organization.id],
        );
        await client.query(
          `INSERT INTO stations (organization_id, name, code)
           VALUES ($1, $2, $3)`,
          [organization.id, dto.stationName?.trim() || 'Main Station', dto.stationCode?.trim().toUpperCase() || 'MAIN'],
        );
        await client.query(
          `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
           VALUES ($1, 'ORGANIZATION_CREATED', 'organization', $2, $3::jsonb)`,
          [actor.id, organization.id, JSON.stringify({ slug: organization.slug, ownerEmail: dto.ownerEmail.toLowerCase() })],
        );
        return { organization, ownerUserId: ownerResult.rows[0].id };
      });

      const invite = this.firebase
        ? await this.firebase.provisionPasswordSetupInvite({
            userId: created.ownerUserId,
            email: dto.ownerEmail,
            fullName: dto.ownerFullName.trim(),
          })
        : {
            firebaseUid: null,
            email: dto.ownerEmail.toLowerCase(),
            emailSent: false,
            delivery: 'not_sent' as const,
            detail: 'Email invitation service is not configured.',
            setupLink: null,
          };

      if (invite.firebaseUid) {
        await this.database
          .query('UPDATE users SET firebase_uid = COALESCE(firebase_uid, $2), updated_at = NOW() WHERE id = $1', [
            created.ownerUserId,
            invite.firebaseUid,
          ])
          .catch(() => undefined);
      }

      return {
        organization: created.organization,
        ownerInvitation: {
          userId: created.ownerUserId,
          email: invite.email,
          emailSent: invite.emailSent,
          mustChangePassword: true,
          delivery: invite.delivery,
          detail: invite.detail,
          setupLink: invite.setupLink,
        },
      };
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('An organisation with this slug or owner email already exists.');
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateOrganizationDto, actor: RequestUser) {
    const result = await this.database.query(
      `UPDATE organizations SET
         name = COALESCE($2, name),
         slug = COALESCE($3, slug),
         status = COALESCE($4, status),
         verification_status = COALESCE($5, verification_status),
         legal_name = COALESCE($6, legal_name),
         gstin = COALESCE($7, gstin),
         state = COALESCE($8, state),
         city = COALESCE($9, city),
         updated_at = NOW()
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, name, slug, status, verification_status AS "verificationStatus", updated_at AS "updatedAt"`,
      [
        id,
        dto.name?.trim() ?? null,
        dto.slug?.toLowerCase() ?? null,
        dto.status ?? null,
        dto.verificationStatus ?? null,
        dto.legalName?.trim() ?? null,
        dto.gstin?.trim() ?? null,
        dto.state?.trim() ?? null,
        dto.city?.trim() ?? null,
      ],
    );
    if (!result.rowCount) throw new NotFoundException('Organisation not found.');
    await this.audit.record(actor, 'ORGANIZATION_UPDATED', 'organization', id, dto as unknown as Record<string, unknown>);
    return result.rows[0];
  }

  async softDelete(id: string, actor: RequestUser) {
    const result = await this.database.query(
      `UPDATE organizations SET deleted_at = NOW(), status = 'INACTIVE', updated_at = NOW()
       WHERE id = $1 AND deleted_at IS NULL RETURNING id`, [id],
    );
    if (!result.rowCount) throw new NotFoundException('Organisation not found.');
    await this.audit.record(actor, 'ORGANIZATION_SOFT_DELETED', 'organization', id);
    return { success: true };
  }

  async restore(id: string, actor: RequestUser) {
    const result = await this.database.query(
      `UPDATE organizations SET deleted_at = NULL, status = 'ACTIVE', updated_at = NOW()
       WHERE id = $1 AND deleted_at IS NOT NULL RETURNING id, name, slug, status`, [id],
    );
    if (!result.rowCount) throw new NotFoundException('Deleted organisation not found.');
    await this.audit.record(actor, 'ORGANIZATION_RESTORED', 'organization', id);
    return result.rows[0];
  }
}
