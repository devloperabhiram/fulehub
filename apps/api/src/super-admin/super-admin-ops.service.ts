import { randomBytes } from 'node:crypto';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuditService } from '../common/audit.service';
import { RequestUser } from '../common/types';
import { DatabaseService } from '../database/database.service';
import { FirebaseService } from '../firebase/firebase.service';
import {
  AddTicketMessageDto,
  CreateAnnouncementDto,
  CreateHelpArticleDto,
  CreateOnboardingDto,
  CreateRecoveryRequestDto,
  CreateTicketDto,
  ReviewOnboardingDto,
  ReviewRecoveryRequestDto,
  SendNotificationDto,
  UpdateFeatureFlagDto,
  UpdateIntegrationDto,
  UpdatePlatformSettingDto,
  UpdateTicketDto,
  UpsertCmsPageDto,
} from './super-admin.dto';

@Injectable()
export class SuperAdminOpsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(FirebaseService) private readonly firebase: FirebaseService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async listSupportTickets(status?: string) {
    const params: unknown[] = [];
    let where = '1=1';
    if (status?.trim()) {
      params.push(status.trim().toUpperCase());
      where = `t.status = $${params.length}`;
    }
    const [tickets, messages] = await Promise.all([
      this.database.query(
        `SELECT t.id, t.ticket_code AS "ticketCode", t.organization_id AS "organizationId",
                o.name AS "organizationName", t.subject, t.description, t.category, t.priority, t.status,
                t.assigned_admin_id AS "assignedAdminId", a.full_name AS "assignedAdminName",
                t.internal_notes AS "internalNotes", t.resolution_notes AS "resolutionNotes",
                t.created_at AS "createdAt", t.updated_at AS "updatedAt", t.resolved_at AS "resolvedAt"
         FROM support_tickets t
         LEFT JOIN organizations o ON o.id = t.organization_id
         LEFT JOIN users a ON a.id = t.assigned_admin_id
         WHERE ${where}
         ORDER BY t.created_at DESC LIMIT 100`,
        params,
      ),
      this.database.query(
        `SELECT id, ticket_id AS "ticketId", sender_name AS "senderName", body, is_internal AS "isInternal", created_at AS "createdAt"
         FROM support_ticket_messages ORDER BY created_at ASC`,
      ),
    ]);
    return { tickets: tickets.rows, messages: messages.rows };
  }

  async createTicket(dto: CreateTicketDto, actor: RequestUser) {
    const code = `FV-${Math.floor(10000 + Math.random() * 89999)}`;
    const res = await this.database.query(
      `INSERT INTO support_tickets (ticket_code, organization_id, user_id, subject, description, category, priority)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, ticket_code AS "ticketCode", subject, priority, status, created_at AS "createdAt"`,
      [code, dto.organizationId ?? null, actor.id, dto.subject.trim(), dto.description.trim(), dto.category.trim(), dto.priority],
    );
    await this.audit.record(actor, 'SUPPORT_TICKET_CREATED', 'support_ticket', res.rows[0].id as string, { code });
    return res.rows[0];
  }

  async updateTicket(id: string, dto: UpdateTicketDto, actor: RequestUser) {
    const res = await this.database.query(
      `UPDATE support_tickets SET
         status = COALESCE($2, status),
         priority = COALESCE($3, priority),
         assigned_admin_id = COALESCE($4::uuid, assigned_admin_id),
         internal_notes = COALESCE($5, internal_notes),
         resolution_notes = COALESCE($6, resolution_notes),
         resolved_at = CASE WHEN $2 IN ('RESOLVED', 'CLOSED') THEN COALESCE(resolved_at, NOW()) ELSE resolved_at END,
         updated_at = NOW()
       WHERE id = $1 RETURNING id, ticket_code AS "ticketCode", status, priority`,
      [id, dto.status ?? null, dto.priority ?? null, dto.assignedAdminId ?? null, dto.internalNotes ?? null, dto.resolutionNotes ?? null],
    );
    if (!res.rowCount) throw new NotFoundException('Support ticket not found.');
    await this.audit.record(actor, 'SUPPORT_TICKET_UPDATED', 'support_ticket', id, dto as unknown as Record<string, unknown>);
    return res.rows[0];
  }

  async addTicketMessage(id: string, dto: AddTicketMessageDto, actor: RequestUser) {
    const res = await this.database.query(
      `INSERT INTO support_ticket_messages (ticket_id, sender_user_id, sender_name, body, is_internal)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, ticket_id AS "ticketId", sender_name AS "senderName", body, is_internal AS "isInternal", created_at AS "createdAt"`,
      [id, actor.id, actor.fullName, dto.body.trim(), Boolean(dto.isInternal)],
    );
    await this.database.query('UPDATE support_tickets SET updated_at = NOW() WHERE id = $1', [id]);
    return res.rows[0];
  }

  async listOnboarding() {
    return this.database
      .query(
        `SELECT a.id, a.organization_name AS "organizationName", a.legal_name AS "legalName", a.gstin,
                a.owner_name AS "ownerName", a.owner_email AS "ownerEmail", a.owner_phone AS "ownerPhone",
                a.state, a.city, a.station_count AS "stationCount", a.checklist, a.status,
                a.reviewer_notes AS "reviewerNotes", a.created_organization_id AS "createdOrganizationId",
                p.name AS "requestedPlanName", a.created_at AS "createdAt"
         FROM onboarding_applications a
         LEFT JOIN subscription_plans p ON p.id = a.requested_plan_id
         ORDER BY a.created_at DESC`,
      )
      .then((r) => r.rows);
  }

  async createOnboarding(dto: CreateOnboardingDto, actor: RequestUser) {
    const res = await this.database.query(
      `INSERT INTO onboarding_applications (organization_name, legal_name, gstin, owner_name, owner_email, owner_phone, state, city, station_count, requested_plan_id)
       VALUES ($1, $2, $3, $4, LOWER($5), $6, $7, $8, $9, $10)
       RETURNING id, organization_name AS "organizationName", owner_email AS "ownerEmail", status, created_at AS "createdAt"`,
      [
        dto.organizationName.trim(),
        dto.legalName?.trim() ?? null,
        dto.gstin?.trim() ?? null,
        dto.ownerName.trim(),
        dto.ownerEmail.trim(),
        dto.ownerPhone?.trim() ?? null,
        dto.state?.trim() ?? null,
        dto.city?.trim() ?? null,
        dto.stationCount ?? 1,
        dto.requestedPlanId ?? null,
      ],
    );
    await this.audit.record(actor, 'ONBOARDING_APPLICATION_CREATED', 'onboarding', res.rows[0].id as string, {
      ownerEmail: dto.ownerEmail.toLowerCase(),
    });
    return res.rows[0];
  }

  async reviewOnboarding(id: string, dto: ReviewOnboardingDto, actor: RequestUser) {
    const appRes = await this.database.query<{
      id: string;
      organization_name: string;
      legal_name: string | null;
      gstin: string | null;
      owner_name: string;
      owner_email: string;
      owner_phone: string | null;
      state: string | null;
      city: string | null;
      created_organization_id: string | null;
      checklist: Record<string, boolean>;
    }>('SELECT * FROM onboarding_applications WHERE id = $1', [id]);
    const app = appRes.rows[0];
    if (!app) throw new NotFoundException('Onboarding application not found.');

    const nextChecklist = { ...(app.checklist ?? {}), ...(dto.checklist ?? {}) };
    let createdOrgId = app.created_organization_id;
    let ownerUserId: string | null = null;
    let ownerInvitation: {
      email: string;
      emailSent: boolean;
      delivery: string;
      detail: string;
      setupLink: string | null;
      mustChangePassword: boolean;
    } | null = null;

    if (dto.status === 'APPROVED' && !createdOrgId) {
      const hash = await argon2.hash(randomBytes(32).toString('base64url'), { type: argon2.argon2id });
      const slug = `${app.organization_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${randomBytes(2).toString('hex')}`;
      try {
        const provisioned = await this.database.transaction(async (client) => {
          const org = await client.query<{ id: string }>(
            `INSERT INTO organizations (name, slug, legal_name, gstin, primary_contact_name, primary_contact_email, owner_phone, state, city, verification_status)
             VALUES ($1, $2, $3, $4, $5, LOWER($6), $7, $8, $9, 'VERIFIED') RETURNING id`,
            [app.organization_name, slug, app.legal_name, app.gstin, app.owner_name, app.owner_email, app.owner_phone, app.state, app.city],
          );
          const owner = await client.query<{ id: string }>(
            `INSERT INTO users (email, full_name, password_hash, phone, must_change_password)
             VALUES (LOWER($1), $2, $3, $4, TRUE) RETURNING id`,
            [app.owner_email, app.owner_name, hash, app.owner_phone],
          );
          await client.query(
            `INSERT INTO organization_memberships (user_id, organization_id, role) VALUES ($1, $2, 'OWNER')`,
            [owner.rows[0].id, org.rows[0].id],
          );
          await client.query(
            `INSERT INTO stations (organization_id, name, code, state, city, owner_name)
             VALUES ($1, $2, 'MAIN', $3, $4, $5)`,
            [org.rows[0].id, `${app.organization_name} Main`, app.state, app.city, app.owner_name],
          );
          return { orgId: org.rows[0].id, ownerUserId: owner.rows[0].id };
        });
        createdOrgId = provisioned.orgId;
        ownerUserId = provisioned.ownerUserId;
      } catch (error) {
        if ((error as { code?: string }).code === '23505') {
          throw new ConflictException('Owner email or organisation slug already exists.');
        }
        throw error;
      }

      if (ownerUserId) {
        const invite = await this.firebase.provisionPasswordSetupInvite({
          userId: ownerUserId,
          email: app.owner_email,
          fullName: app.owner_name,
        });
        if (invite.firebaseUid) {
          await this.database
            .query('UPDATE users SET firebase_uid = COALESCE(firebase_uid, $2), updated_at = NOW() WHERE id = $1', [
              ownerUserId,
              invite.firebaseUid,
            ])
            .catch(() => undefined);
        }
        ownerInvitation = {
          email: invite.email,
          emailSent: invite.emailSent,
          delivery: invite.delivery,
          detail: invite.detail,
          setupLink: invite.setupLink,
          mustChangePassword: true,
        };
      }
    }

    await this.database.query(
      `UPDATE onboarding_applications SET
         status = $2,
         reviewer_notes = COALESCE($3, reviewer_notes),
         checklist = $4::jsonb,
         created_organization_id = COALESCE($5::uuid, created_organization_id),
         updated_at = NOW()
       WHERE id = $1`,
      [id, dto.status, dto.reviewerNotes ?? null, JSON.stringify(nextChecklist), createdOrgId],
    );
    await this.audit.record(actor, `ONBOARDING_${dto.status}`, 'onboarding', id, { createdOrgId });
    return { status: dto.status, createdOrganizationId: createdOrgId, ownerInvitation };
  }

  async getPlatformAnalytics() {
    const [growth, retention, geo, modules] = await Promise.all([
      this.database.query(`
        SELECT TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') AS month, COUNT(*)::int AS "newOrganizations"
        FROM organizations WHERE deleted_at IS NULL
        GROUP BY DATE_TRUNC('month', created_at) ORDER BY DATE_TRUNC('month', created_at) ASC LIMIT 12
      `),
      this.database.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'ACTIVE')::int AS active,
          COUNT(*) FILTER (WHERE status = 'TRIAL')::int AS trial,
          COUNT(*) FILTER (WHERE status = 'EXPIRED')::int AS expired,
          COUNT(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled
        FROM organization_subscriptions
      `),
      this.database.query(`
        SELECT COALESCE(state, 'Unspecified') AS state, COUNT(*)::int AS organizations,
               (SELECT COUNT(*)::int FROM stations s WHERE s.state = o.state AND s.deleted_at IS NULL) AS stations
        FROM organizations o WHERE o.deleted_at IS NULL GROUP BY COALESCE(state, 'Unspecified'), o.state ORDER BY organizations DESC LIMIT 12
      `),
      this.database.query(`
        SELECT m.name, m.category, COUNT(om.id) FILTER (WHERE om.is_enabled = TRUE)::int AS "activeTenants"
        FROM platform_modules m LEFT JOIN organization_modules om ON om.module_key = m.key
        GROUP BY m.key, m.name, m.category ORDER BY "activeTenants" DESC
      `),
    ]);
    return {
      organizationGrowth: growth.rows,
      subscriptionBreakdown: retention.rows[0],
      geographicDistribution: geo.rows,
      moduleAdoption: modules.rows,
    };
  }

  async listNotifications() {
    return this.database
      .query(
        `SELECT n.id, n.channel, n.category, n.title, n.message, n.delivery_status AS "deliveryStatus",
                o.name AS "organizationName", n.created_at AS "createdAt"
         FROM platform_notifications n
         LEFT JOIN organizations o ON o.id = n.organization_id
         ORDER BY n.created_at DESC LIMIT 80`,
      )
      .then((r) => r.rows);
  }

  async sendNotification(dto: SendNotificationDto, actor: RequestUser) {
    const res = await this.database.query(
      `INSERT INTO platform_notifications (organization_id, channel, category, title, message, delivery_status)
       VALUES ($1, $2, $3, $4, $5, 'DELIVERED')
       RETURNING id, channel, title, delivery_status AS "deliveryStatus", created_at AS "createdAt"`,
      [dto.organizationId ?? null, dto.channel, dto.category.trim(), dto.title.trim(), dto.message.trim()],
    );
    await this.audit.record(actor, 'PLATFORM_NOTIFICATION_SENT', 'notification', res.rows[0].id as string, {
      channel: dto.channel,
    });
    return res.rows[0];
  }

  async listAnnouncements() {
    return this.database
      .query(
        `SELECT id, title, body, category, target_roles AS "targetRoles", target_plans AS "targetPlans",
                status, publish_at AS "publishAt", expires_at AS "expiresAt", created_at AS "createdAt"
         FROM platform_announcements ORDER BY created_at DESC`,
      )
      .then((r) => r.rows);
  }

  async createAnnouncement(dto: CreateAnnouncementDto, actor: RequestUser) {
    const res = await this.database.query(
      `INSERT INTO platform_announcements (title, body, category, target_roles, status, created_by)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6)
       RETURNING id, title, category, status, publish_at AS "publishAt"`,
      [dto.title.trim(), dto.body.trim(), dto.category.trim(), JSON.stringify(dto.targetRoles ?? ['ALL']), dto.status ?? 'ACTIVE', actor.id],
    );
    await this.audit.record(actor, 'ANNOUNCEMENT_CREATED', 'announcement', res.rows[0].id as string, { title: dto.title });
    return res.rows[0];
  }

  async listFeatureFlags() {
    return this.database
      .query(
        `SELECT key, name, description, is_enabled AS "isEnabled", rollout_percentage AS "rolloutPercentage",
                scope_type AS "scopeType", target_ids AS "targetIds", updated_at AS "updatedAt"
         FROM feature_flags ORDER BY key`,
      )
      .then((r) => r.rows);
  }

  async updateFeatureFlag(key: string, dto: UpdateFeatureFlagDto, actor: RequestUser) {
    const res = await this.database.query(
      `UPDATE feature_flags SET
         is_enabled = COALESCE($2, is_enabled),
         rollout_percentage = COALESCE($3, rollout_percentage),
         scope_type = COALESCE($4, scope_type),
         updated_by = $5,
         updated_at = NOW()
       WHERE key = $1 RETURNING key, name, is_enabled AS "isEnabled", rollout_percentage AS "rolloutPercentage", scope_type AS "scopeType"`,
      [key, dto.isEnabled ?? null, dto.rolloutPercentage ?? null, dto.scopeType ?? null, actor.id],
    );
    if (!res.rowCount) throw new NotFoundException('Feature flag not found.');
    await this.audit.record(actor, 'FEATURE_FLAG_UPDATED', 'feature_flag', null, { key, ...dto });
    return res.rows[0];
  }

  async getSecurityCentre() {
    const [failedLogins, sessions, policyRow, securityAudits] = await Promise.all([
      this.database.query(
        `SELECT id, email, full_name AS "fullName", platform_role AS "platformRole",
                failed_login_count AS "failedLoginCount", last_login_at AS "lastLoginAt"
         FROM users WHERE deleted_at IS NULL AND failed_login_count > 0 ORDER BY failed_login_count DESC LIMIT 20`,
      ),
      this.database.query(
        `SELECT s.id, u.email, u.full_name AS "fullName", u.platform_role AS "platformRole",
                s.ip_address AS "ipAddress", s.device_label AS "deviceLabel", s.last_active_at AS "lastActiveAt"
         FROM user_sessions s JOIN users u ON u.id = s.user_id
         WHERE s.is_revoked = FALSE ORDER BY s.last_active_at DESC LIMIT 30`,
      ),
      this.database.query(`SELECT value FROM platform_settings WHERE key = 'security_policy'`),
      this.database.query(
        `SELECT id, action, entity_type AS "entityType", metadata, created_at AS "createdAt"
         FROM audit_logs WHERE action ILIKE '%LOGIN%' OR action ILIKE '%ADMIN%' OR action ILIKE '%PASSWORD%'
         ORDER BY created_at DESC LIMIT 25`,
      ),
    ]);

    return {
      failedLogins: failedLogins.rows,
      activeSessions: sessions.rows,
      policy: policyRow.rows[0]?.value ?? {},
      recentSecurityEvents: securityAudits.rows,
    };
  }

  async revokeSession(sessionId: string, actor: RequestUser) {
    const res = await this.database.query(
      'UPDATE user_sessions SET is_revoked = TRUE WHERE id = $1 RETURNING id, user_id AS "userId"',
      [sessionId],
    );
    if (!res.rowCount) throw new NotFoundException('Active session not found.');
    await this.audit.record(actor, 'SESSION_REVOKED', 'user_session', sessionId);
    return { success: true };
  }

  async listSettings() {
    return this.database
      .query(`SELECT key, category, value, updated_at AS "updatedAt" FROM platform_settings ORDER BY category, key`)
      .then((r) => r.rows);
  }

  async updateSetting(dto: UpdatePlatformSettingDto, actor: RequestUser) {
    const res = await this.database.query(
      `INSERT INTO platform_settings (key, category, value, updated_by, updated_at)
       VALUES ($1, 'GENERAL', $2::jsonb, $3, NOW())
       ON CONFLICT (key) DO UPDATE SET
         value = EXCLUDED.value,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING key, category, value, updated_at AS "updatedAt"`,
      [dto.key.trim(), JSON.stringify(dto.value), actor.id],
    );
    await this.audit.record(actor, 'PLATFORM_SETTING_UPDATED', 'platform_setting', null, { key: dto.key });
    return res.rows[0];
  }

  async listIntegrations() {
    const fb = this.firebase.getStatus();
    const rows = await this.database
      .query(
        `SELECT key, name, category, provider, status, config_public AS "configPublic",
                has_secret AS "hasSecret", last_checked_at AS "lastCheckedAt"
         FROM platform_integrations ORDER BY category, name`,
      )
      .then((r) => r.rows);

    return rows.map((row) => {
      if (row.key === 'firebase_auth') {
        return { ...row, status: fb.authConfigured ? 'CONNECTED' : 'NOT_CONFIGURED' };
      }
      if (row.key === 'firebase_storage') {
        return { ...row, status: fb.storageConfigured ? 'CONNECTED' : 'NOT_CONFIGURED' };
      }
      return row;
    });
  }

  async updateIntegration(key: string, dto: UpdateIntegrationDto, actor: RequestUser) {
    const res = await this.database.query(
      `UPDATE platform_integrations SET
         status = $2,
         config_public = COALESCE($3::jsonb, config_public),
         has_secret = COALESCE($4, has_secret),
         last_checked_at = NOW(),
         updated_at = NOW()
       WHERE key = $1 RETURNING key, name, status, config_public AS "configPublic", has_secret AS "hasSecret"`,
      [key, dto.status, dto.configPublic ? JSON.stringify(dto.configPublic) : null, dto.hasSecret ?? null],
    );
    if (!res.rowCount) throw new NotFoundException('Integration not found.');
    await this.audit.record(actor, 'INTEGRATION_UPDATED', 'platform_integration', null, { key, status: dto.status });
    return res.rows[0];
  }

  async listCmsPages() {
    return this.database
      .query(
        `SELECT slug, title, section_type AS "sectionType", content, seo_title AS "seoTitle",
                seo_description AS "seoDescription", status, updated_at AS "updatedAt"
         FROM cms_pages ORDER BY slug`,
      )
      .then((r) => r.rows);
  }

  async upsertCmsPage(dto: UpsertCmsPageDto, actor: RequestUser) {
    const res = await this.database.query(
      `INSERT INTO cms_pages (slug, title, content, seo_title, seo_description, status, updated_by, updated_at)
       VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7, NOW())
       ON CONFLICT (slug) DO UPDATE SET
         title = EXCLUDED.title,
         content = EXCLUDED.content,
         seo_title = EXCLUDED.seo_title,
         seo_description = EXCLUDED.seo_description,
         status = EXCLUDED.status,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING slug, title, status, updated_at AS "updatedAt"`,
      [dto.slug.trim(), dto.title.trim(), JSON.stringify(dto.content), dto.seoTitle ?? null, dto.seoDescription ?? null, dto.status, actor.id],
    );
    await this.audit.record(actor, 'CMS_PAGE_UPDATED', 'cms_page', null, { slug: dto.slug, status: dto.status });
    return res.rows[0];
  }

  async listHelpArticles() {
    return this.database
      .query(
        `SELECT id, slug, title, audience, category, summary, body, is_published AS "isPublished", updated_at AS "updatedAt"
         FROM help_articles ORDER BY updated_at DESC`,
      )
      .then((r) => r.rows);
  }

  async createHelpArticle(dto: CreateHelpArticleDto, actor: RequestUser) {
    const res = await this.database.query(
      `INSERT INTO help_articles (slug, title, audience, category, summary, body)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, slug, title, audience, category`,
      [dto.slug.trim(), dto.title.trim(), dto.audience, dto.category.trim(), dto.summary.trim(), dto.body.trim()],
    );
    await this.audit.record(actor, 'HELP_ARTICLE_CREATED', 'help_article', res.rows[0].id as string, { slug: dto.slug });
    return res.rows[0];
  }

  async listDataRecovery() {
    const [requests, backups] = await Promise.all([
      this.database.query(
        `SELECT r.id, r.organization_id AS "organizationId", o.name AS "organizationName",
                r.request_type AS "requestType", r.status, r.reason, r.target_point AS "targetPoint",
                r.created_at AS "createdAt", r.updated_at AS "updatedAt"
         FROM data_recovery_requests r
         LEFT JOIN organizations o ON o.id = r.organization_id
         ORDER BY r.created_at DESC`,
      ),
      this.database.query(
        `SELECT id, backup_type AS "backupType", verification_status AS "verificationStatus",
                recovery_point AS "recoveryPoint", created_at AS "createdAt"
         FROM backup_records ORDER BY created_at DESC LIMIT 20`,
      ),
    ]);
    return { requests: requests.rows, backups: backups.rows };
  }

  async createRecoveryRequest(dto: CreateRecoveryRequestDto, actor: RequestUser) {
    const res = await this.database.query(
      `INSERT INTO data_recovery_requests (organization_id, request_type, requested_by, reason, target_point)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, request_type AS "requestType", status, reason, created_at AS "createdAt"`,
      [dto.organizationId ?? null, dto.requestType, actor.id, dto.reason.trim(), dto.targetPoint ?? null],
    );
    await this.audit.record(actor, 'DATA_RECOVERY_REQUESTED', 'data_recovery_request', res.rows[0].id as string, {
      requestType: dto.requestType,
    });
    return res.rows[0];
  }

  async reviewRecoveryRequest(id: string, dto: ReviewRecoveryRequestDto, actor: RequestUser) {
    const res = await this.database.query(
      `UPDATE data_recovery_requests SET status = $2, approved_by = $3, updated_at = NOW()
       WHERE id = $1 RETURNING id, request_type AS "requestType", status`,
      [id, dto.status, actor.id],
    );
    if (!res.rowCount) throw new NotFoundException('Recovery request not found.');
    await this.audit.record(actor, `DATA_RECOVERY_${dto.status}`, 'data_recovery_request', id);
    return res.rows[0];
  }
}
