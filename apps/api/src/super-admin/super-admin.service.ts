import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuditService } from '../common/audit.service';
import { RequestUser } from '../common/types';
import { DatabaseService } from '../database/database.service';
import { FirebaseService } from '../firebase/firebase.service';
import {
  AssignSubscriptionDto,
  CreatePlanDto,
  CreateRefundRequestDto,
  RecordPaymentDto,
  ResolveRefundDto,
  SetOrgModuleDto,
  UpdateModuleDto,
  UpdateSubscriptionDto,
} from './super-admin.dto';

@Injectable()
export class SuperAdminService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Optional() @Inject(FirebaseService) private readonly firebase?: FirebaseService,
  ) {}

  async overview() {
    const [kpiRes, revenueRes, recentActivityRes, pendingRes, orgGeoRes, moduleStatsRes] = await Promise.all([
      this.database.query(`
        SELECT
          (SELECT COUNT(*)::int FROM organizations WHERE deleted_at IS NULL) AS "totalOrganizations",
          (SELECT COUNT(*)::int FROM organizations WHERE deleted_at IS NULL AND status = 'ACTIVE') AS "activeOrganizations",
          (SELECT COUNT(*)::int FROM organizations WHERE deleted_at IS NULL AND status = 'SUSPENDED') AS "suspendedOrganizations",
          (SELECT COUNT(*)::int FROM organizations WHERE deleted_at IS NULL AND verification_status = 'PENDING') AS "pendingOrganizations",
          (SELECT COUNT(*)::int FROM stations WHERE deleted_at IS NULL) AS "totalStations",
          (SELECT COUNT(*)::int FROM stations WHERE deleted_at IS NULL AND status = 'ACTIVE') AS "activeStations",
          (SELECT COUNT(*)::int FROM stations WHERE deleted_at IS NULL AND status <> 'ACTIVE') AS "inactiveStations",
          (SELECT COUNT(*)::int FROM users WHERE deleted_at IS NULL) AS "totalUsers",
          (SELECT COUNT(*)::int FROM users WHERE deleted_at IS NULL AND platform_role = 'ADMIN') AS "totalAdmins",
          (SELECT COUNT(*)::int FROM organization_subscriptions WHERE status = 'ACTIVE') AS "activeSubscriptions",
          (SELECT COUNT(*)::int FROM organization_subscriptions WHERE status = 'EXPIRED') AS "expiredSubscriptions",
          (SELECT COUNT(*)::int FROM organization_subscriptions WHERE status = 'TRIAL') AS "trialAccounts",
          (SELECT COALESCE(SUM(amount), 0)::numeric(12,2) FROM billing_payments WHERE status = 'PENDING') AS "pendingPaymentsAmount",
          (SELECT COUNT(*)::int FROM billing_payments WHERE status = 'PENDING') AS "pendingPaymentsCount",
          (SELECT COUNT(*)::int FROM support_tickets WHERE status IN ('OPEN', 'IN_PROGRESS')) AS "openTickets",
          (SELECT COUNT(*)::int FROM onboarding_applications WHERE status IN ('PENDING', 'IN_REVIEW')) AS "pendingOnboarding",
          (SELECT COUNT(*)::int FROM refund_requests WHERE status = 'PENDING') AS "pendingRefunds"
      `),
      this.database.query(`
        SELECT
          COALESCE(SUM(CASE WHEN status = 'ACTIVE' AND billing_cycle = 'MONTHLY' THEN amount
                            WHEN status = 'ACTIVE' AND billing_cycle = 'QUARTERLY' THEN amount / 3.0
                            WHEN status = 'ACTIVE' AND billing_cycle = 'ANNUAL' THEN amount / 12.0
                            ELSE 0 END), 0)::numeric(12,2) AS mrr,
          COALESCE(SUM(CASE WHEN status = 'ACTIVE' AND billing_cycle = 'MONTHLY' THEN amount * 12.0
                            WHEN status = 'ACTIVE' AND billing_cycle = 'QUARTERLY' THEN amount * 4.0
                            WHEN status = 'ACTIVE' AND billing_cycle = 'ANNUAL' THEN amount
                            ELSE 0 END), 0)::numeric(12,2) AS arr,
          COALESCE((SELECT SUM(amount) FROM billing_payments WHERE status = 'SUCCESS' AND paid_at >= DATE_TRUNC('day', NOW())), 0)::numeric(12,2) AS "todayRevenue",
          COALESCE((SELECT SUM(amount) FROM billing_payments WHERE status = 'SUCCESS'), 0)::numeric(12,2) AS "totalCollected"
        FROM organization_subscriptions
      `),
      this.database.query(`
        SELECT a.id, a.action, a.entity_type AS "entityType", a.created_at AS "createdAt",
               u.full_name AS "actorName", u.email AS "actorEmail"
        FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id
        ORDER BY a.created_at DESC LIMIT 10
      `),
      this.database.query(`
        SELECT 'ONBOARDING' AS kind, COUNT(*)::int AS count FROM onboarding_applications WHERE status IN ('PENDING', 'IN_REVIEW')
        UNION ALL
        SELECT 'REFUNDS' AS kind, COUNT(*)::int AS count FROM refund_requests WHERE status = 'PENDING'
        UNION ALL
        SELECT 'TICKETS' AS kind, COUNT(*)::int AS count FROM support_tickets WHERE status IN ('OPEN', 'IN_PROGRESS')
        UNION ALL
        SELECT 'FAILED_PAYMENTS' AS kind, COUNT(*)::int AS count FROM billing_payments WHERE status = 'FAILED'
      `),
      this.database.query(`
        SELECT COALESCE(state, 'Unspecified') AS state, COUNT(*)::int AS count
        FROM organizations WHERE deleted_at IS NULL GROUP BY COALESCE(state, 'Unspecified') ORDER BY count DESC LIMIT 8
      `),
      this.database.query(`
        SELECT m.key, m.name, m.is_globally_enabled AS "globallyEnabled",
               COUNT(om.id) FILTER (WHERE om.is_enabled = TRUE)::int AS "enabledOrganizations"
        FROM platform_modules m
        LEFT JOIN organization_modules om ON om.module_key = m.key
        GROUP BY m.key, m.name, m.is_globally_enabled
        ORDER BY "enabledOrganizations" DESC, m.name ASC LIMIT 8
      `),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      kpis: kpiRes.rows[0],
      revenue: revenueRes.rows[0],
      pendingActions: pendingRes.rows,
      recentActivity: recentActivityRes.rows,
      organizationsByState: orgGeoRes.rows,
      moduleUsage: moduleStatsRes.rows,
    };
  }

  async listStations(status?: string) {
    const params: unknown[] = [];
    let filter = 's.deleted_at IS NULL AND o.deleted_at IS NULL';
    if (status?.trim()) {
      params.push(status.trim().toUpperCase());
      filter += ` AND s.status = $${params.length}`;
    }
    const res = await this.database.query(
      `SELECT s.id, s.organization_id AS "organizationId", o.name AS "organizationName",
              s.name, s.code, s.address, s.state, s.district, s.city,
              s.gps_coordinates AS "gpsCoordinates", s.owner_name AS "ownerName", s.manager_name AS "managerName",
              s.status, s.created_at AS "createdAt"
       FROM stations s
       JOIN organizations o ON o.id = s.organization_id
       WHERE ${filter}
       ORDER BY o.name ASC, s.created_at DESC`,
      params,
    );
    return res.rows;
  }

  async updateStation(id: string, body: Record<string, unknown>, actor: RequestUser) {
    const res = await this.database.query(
      `UPDATE stations SET
         status = COALESCE($2, status),
         owner_name = COALESCE($3, owner_name),
         manager_name = COALESCE($4, manager_name),
         state = COALESCE($5, state),
         city = COALESCE($6, city),
         gps_coordinates = COALESCE($7, gps_coordinates),
         updated_at = NOW()
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, name, code, status, state, city, owner_name AS "ownerName", manager_name AS "managerName"`,
      [
        id,
        typeof body.status === 'string' ? body.status : null,
        typeof body.ownerName === 'string' ? body.ownerName : null,
        typeof body.managerName === 'string' ? body.managerName : null,
        typeof body.state === 'string' ? body.state : null,
        typeof body.city === 'string' ? body.city : null,
        typeof body.gpsCoordinates === 'string' ? body.gpsCoordinates : null,
      ],
    );
    if (!res.rowCount) throw new NotFoundException('Station not found.');
    await this.audit.record(actor, 'STATION_UPDATED', 'station', id, body);
    return res.rows[0];
  }

  async listUsers(role?: string, search?: string) {
    const params: unknown[] = [];
    const conditions = ['u.deleted_at IS NULL'];
    if (role?.trim()) {
      const upper = role.trim().toUpperCase();
      if (['SUPER_ADMIN', 'DEVELOPER', 'ADMIN'].includes(upper)) {
        params.push(upper);
        conditions.push(`u.platform_role = $${params.length}`);
      } else {
        params.push(upper);
        conditions.push(`EXISTS (SELECT 1 FROM organization_memberships om WHERE om.user_id = u.id AND om.role::text = $${params.length} AND om.is_active = TRUE)`);
      }
    }
    if (search?.trim()) {
      params.push(`%${search.trim()}%`);
      conditions.push(`(u.email ILIKE $${params.length} OR u.full_name ILIKE $${params.length})`);
    }

    const res = await this.database.query(
      `SELECT u.id, u.email, u.full_name AS "fullName", u.platform_role AS "platformRole",
              u.admin_category AS "adminCategory", u.is_active AS "isActive",
              COALESCE(u.email_verified, FALSE) AS "emailVerified",
              (u.firebase_uid IS NOT NULL) AS "firebaseLinked",
              u.last_login_at AS "lastLoginAt", u.created_at AS "createdAt",
              COALESCE(
                jsonb_agg(jsonb_build_object('organizationId', o.id, 'organizationName', o.name, 'role', m.role))
                FILTER (WHERE m.id IS NOT NULL),
                '[]'::jsonb
              ) AS memberships
       FROM users u
       LEFT JOIN organization_memberships m ON m.user_id = u.id AND m.is_active = TRUE
       LEFT JOIN organizations o ON o.id = m.organization_id AND o.deleted_at IS NULL
       WHERE ${conditions.join(' AND ')}
       GROUP BY u.id
       ORDER BY u.created_at DESC LIMIT 200`,
      params,
    );
    return res.rows;
  }

  async updateUserStatus(id: string, isActive: boolean, actor: RequestUser) {
    if (id === actor.id && !isActive) {
      throw new BadRequestException('Super Admin cannot suspend or deactivate their own owner account.');
    }
    const target = await this.database.query<{ platform_role: string | null }>('SELECT platform_role FROM users WHERE id = $1 AND deleted_at IS NULL', [id]);
    if (!target.rowCount) throw new NotFoundException('User account not found.');
    if (target.rows[0].platform_role === 'DEVELOPER') {
      throw new BadRequestException('Developer accounts are managed inside the Developer Team directory.');
    }

    const res = await this.database.query(
      `UPDATE users SET is_active = $2,
         token_version = CASE WHEN $2 = FALSE THEN token_version + 1 ELSE token_version END,
         updated_at = NOW()
       WHERE id = $1 RETURNING id, email, is_active AS "isActive"`,
      [id, isActive],
    );
    await this.audit.record(actor, isActive ? 'USER_ACTIVATED' : 'USER_SUSPENDED', 'user', id);
    return res.rows[0];
  }

  async resetUserPassword(id: string, actor: RequestUser) {
    const hash = await argon2.hash(randomBytes(32).toString('base64url'), { type: argon2.argon2id });
    const res = await this.database.query<{
      id: string;
      email: string;
      full_name: string;
      firebase_uid: string | null;
    }>(
      `UPDATE users SET password_hash = $2, must_change_password = TRUE,
       token_version = token_version + 1, updated_at = NOW()
       WHERE id = $1 AND deleted_at IS NULL AND COALESCE(platform_role::text, '') <> 'DEVELOPER'
       RETURNING id, email, full_name, firebase_uid`,
      [id, hash],
    );
    if (!res.rowCount) throw new NotFoundException('User account not found or restricted.');
    const row = res.rows[0];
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
    await this.audit.record(actor, 'USER_PASSWORD_RESET', 'user', id, { delivery: invite.delivery });
    return {
      email: invite.email,
      emailSent: invite.emailSent,
      delivery: invite.delivery,
      detail: invite.detail,
      setupLink: invite.setupLink,
      mustChangePassword: true,
    };
  }

  async getSubscriptionsOverview() {
    const [plans, subscriptions] = await Promise.all([
      this.database.query(
        `SELECT id, name, description, monthly_price AS "monthlyPrice", quarterly_price AS "quarterlyPrice",
                annual_price AS "annualPrice", trial_days AS "trialDays", max_stations AS "maxStations",
                max_users AS "maxUsers", storage_limit_mb AS "storageLimitMb", api_limit_monthly AS "apiLimitMonthly",
                modules, support_level AS "supportLevel", status, created_at AS "createdAt"
         FROM subscription_plans ORDER BY monthly_price ASC, created_at DESC`,
      ),
      this.database.query(
        `SELECT s.id, s.organization_id AS "organizationId", o.name AS "organizationName",
                s.plan_id AS "planId", p.name AS "planName", s.billing_cycle AS "billingCycle",
                s.status, s.amount, s.discount_percent AS "discountPercent",
                s.trial_ends_at AS "trialEndsAt", s.current_period_start AS "currentPeriodStart",
                s.current_period_end AS "currentPeriodEnd", s.auto_renew AS "autoRenew", s.created_at AS "createdAt"
         FROM organization_subscriptions s
         JOIN organizations o ON o.id = s.organization_id
         JOIN subscription_plans p ON p.id = s.plan_id
         ORDER BY s.created_at DESC`,
      ),
    ]);
    return { plans: plans.rows, subscriptions: subscriptions.rows };
  }

  async createPlan(dto: CreatePlanDto, actor: RequestUser) {
    const res = await this.database.query(
      `INSERT INTO subscription_plans (name, description, monthly_price, quarterly_price, annual_price, trial_days, max_stations, max_users, storage_limit_mb, api_limit_monthly, modules, support_level)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12)
       RETURNING id, name, monthly_price AS "monthlyPrice", status`,
      [
        dto.name.trim(),
        dto.description?.trim() ?? null,
        dto.monthlyPrice,
        dto.quarterlyPrice,
        dto.annualPrice,
        dto.trialDays,
        dto.maxStations,
        dto.maxUsers,
        dto.storageLimitMb,
        dto.apiLimitMonthly,
        JSON.stringify(dto.modules ?? []),
        dto.supportLevel ?? 'STANDARD',
      ],
    );
    await this.audit.record(actor, 'SUBSCRIPTION_PLAN_CREATED', 'subscription_plan', res.rows[0].id as string, { name: dto.name });
    return res.rows[0];
  }

  async assignSubscription(dto: AssignSubscriptionDto, actor: RequestUser) {
    const planRes = await this.database.query<{
      monthly_price: string;
      quarterly_price: string;
      annual_price: string;
      trial_days: number;
    }>('SELECT monthly_price, quarterly_price, annual_price, trial_days FROM subscription_plans WHERE id = $1', [dto.planId]);
    const plan = planRes.rows[0];
    if (!plan) throw new NotFoundException('Subscription plan not found.');

    const basePrice =
      dto.billingCycle === 'ANNUAL'
        ? Number(plan.annual_price)
        : dto.billingCycle === 'QUARTERLY'
          ? Number(plan.quarterly_price)
          : Number(plan.monthly_price);
    const discount = dto.discountPercent ?? 0;
    const finalAmount = Number((basePrice * (1 - discount / 100)).toFixed(2));
    const days = dto.status === 'TRIAL' ? plan.trial_days : dto.billingCycle === 'ANNUAL' ? 365 : dto.billingCycle === 'QUARTERLY' ? 90 : 30;

    const res = await this.database.query(
      `INSERT INTO organization_subscriptions (organization_id, plan_id, billing_cycle, status, amount, discount_percent, trial_ends_at, current_period_end)
       VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $4 = 'TRIAL' THEN NOW() + ($7 || ' days')::interval ELSE NULL END, NOW() + ($7 || ' days')::interval)
       RETURNING id, organization_id AS "organizationId", plan_id AS "planId", status, amount`,
      [dto.organizationId, dto.planId, dto.billingCycle, dto.status ?? 'ACTIVE', finalAmount, discount, String(days)],
    );
    await this.audit.record(actor, 'SUBSCRIPTION_ASSIGNED', 'organization_subscription', res.rows[0].id as string, {
      organizationId: dto.organizationId,
      planId: dto.planId,
      amount: finalAmount,
    });
    return res.rows[0];
  }

  async updateSubscription(id: string, dto: UpdateSubscriptionDto, actor: RequestUser) {
    const res = await this.database.query(
      `UPDATE organization_subscriptions SET
         plan_id = COALESCE($2::uuid, plan_id),
         status = COALESCE($3, status),
         billing_cycle = COALESCE($4, billing_cycle),
         discount_percent = COALESCE($5, discount_percent),
         current_period_end = CASE WHEN $6::int IS NOT NULL THEN current_period_end + ($6 || ' days')::interval ELSE current_period_end END,
         updated_at = NOW()
       WHERE id = $1 RETURNING id, status, current_period_end AS "currentPeriodEnd"`,
      [id, dto.planId ?? null, dto.status ?? null, dto.billingCycle ?? null, dto.discountPercent ?? null, dto.extendDays ?? null],
    );
    if (!res.rowCount) throw new NotFoundException('Subscription not found.');
    await this.audit.record(actor, 'SUBSCRIPTION_UPDATED', 'organization_subscription', id, dto as unknown as Record<string, unknown>);
    return res.rows[0];
  }

  async getBillingOverview() {
    const [payments, refunds, summary] = await Promise.all([
      this.database.query(
        `SELECT p.id, p.organization_id AS "organizationId", o.name AS "organizationName",
                p.transaction_ref AS "transactionRef", p.invoice_number AS "invoiceNumber",
                p.amount, p.tax_amount AS "taxAmount", p.currency, p.payment_method AS "paymentMethod",
                p.gateway, p.status, p.paid_at AS "paidAt", p.created_at AS "createdAt"
         FROM billing_payments p
         JOIN organizations o ON o.id = p.organization_id
         ORDER BY p.created_at DESC LIMIT 100`,
      ),
      this.database.query(
        `SELECT r.id, r.payment_id AS "paymentId", o.name AS "organizationName",
                r.amount, r.reason, r.status, r.created_at AS "createdAt", r.resolved_at AS "resolvedAt"
         FROM refund_requests r
         JOIN organizations o ON o.id = r.organization_id
         ORDER BY r.created_at DESC LIMIT 50`,
      ),
      this.database.query(`
        SELECT
          COUNT(*)::int AS "totalPayments",
          COUNT(*) FILTER (WHERE status = 'SUCCESS')::int AS "successfulPayments",
          COUNT(*) FILTER (WHERE status = 'FAILED')::int AS "failedPayments",
          COUNT(*) FILTER (WHERE status = 'PENDING')::int AS "pendingPayments",
          COUNT(*) FILTER (WHERE status = 'REFUNDED')::int AS "refundedPayments",
          COALESCE(SUM(amount) FILTER (WHERE status = 'SUCCESS'), 0)::numeric(12,2) AS "totalCollected",
          COALESCE(SUM(amount) FILTER (WHERE status = 'PENDING'), 0)::numeric(12,2) AS "outstandingAmount",
          COALESCE(SUM(amount) FILTER (WHERE status = 'REFUNDED'), 0)::numeric(12,2) AS "totalRefunded"
        FROM billing_payments
      `),
    ]);
    return { summary: summary.rows[0], payments: payments.rows, refunds: refunds.rows };
  }

  async recordPayment(dto: RecordPaymentDto, actor: RequestUser) {
    const txRef = `TXN-${Date.now().toString(36).toUpperCase()}-${randomBytes(2).toString('hex').toUpperCase()}`;
    const invNo = `INV-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`;
    const tax = dto.taxAmount ?? Number((dto.amount * 0.18).toFixed(2));
    const res = await this.database.query(
      `INSERT INTO billing_payments (organization_id, subscription_id, transaction_ref, invoice_number, amount, tax_amount, payment_method, gateway, status, paid_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CASE WHEN $9 = 'SUCCESS' THEN NOW() ELSE NULL END)
       RETURNING id, transaction_ref AS "transactionRef", invoice_number AS "invoiceNumber", amount, status`,
      [dto.organizationId, dto.subscriptionId ?? null, txRef, invNo, dto.amount, tax, dto.paymentMethod, dto.gateway ?? 'RPAY', dto.status],
    );
    await this.audit.record(actor, 'PAYMENT_RECORDED', 'billing_payment', res.rows[0].id as string, {
      txRef,
      amount: dto.amount,
      status: dto.status,
    });
    return res.rows[0];
  }

  async createRefundRequest(dto: CreateRefundRequestDto, actor: RequestUser) {
    const pay = await this.database.query<{ id: string; organization_id: string; amount: string }>(
      'SELECT id, organization_id, amount FROM billing_payments WHERE id = $1',
      [dto.paymentId],
    );
    if (!pay.rowCount) throw new NotFoundException('Payment transaction not found.');
    if (dto.amount > Number(pay.rows[0].amount)) {
      throw new BadRequestException('Refund amount cannot exceed original payment amount.');
    }
    const res = await this.database.query(
      `INSERT INTO refund_requests (payment_id, organization_id, amount, reason, requested_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, status, amount`,
      [dto.paymentId, pay.rows[0].organization_id, dto.amount, dto.reason.trim(), actor.id],
    );
    await this.audit.record(actor, 'REFUND_REQUESTED', 'refund_request', res.rows[0].id as string, {
      paymentId: dto.paymentId,
      amount: dto.amount,
    });
    return res.rows[0];
  }

  async resolveRefund(id: string, dto: ResolveRefundDto, actor: RequestUser) {
    const res = await this.database.query(
      `UPDATE refund_requests SET status = $2, approved_by = $3, resolved_at = NOW()
       WHERE id = $1 RETURNING id, payment_id AS "paymentId", status`,
      [id, dto.status, actor.id],
    );
    if (!res.rowCount) throw new NotFoundException('Refund request not found.');
    if (dto.status === 'PROCESSED') {
      await this.database.query(`UPDATE billing_payments SET status = 'REFUNDED' WHERE id = $1`, [res.rows[0].paymentId]);
    }
    await this.audit.record(actor, `REFUND_${dto.status}`, 'refund_request', id);
    return res.rows[0];
  }

  async getRevenueAnalytics() {
    const [totals, byPlan, byOrg, monthly] = await Promise.all([
      this.database.query(`
        SELECT
          COALESCE(SUM(amount) FILTER (WHERE status = 'SUCCESS'), 0)::numeric(12,2) AS "grossRevenue",
          COALESCE(SUM(tax_amount) FILTER (WHERE status = 'SUCCESS'), 0)::numeric(12,2) AS "taxTotal",
          COALESCE(SUM(amount) FILTER (WHERE status = 'REFUNDED'), 0)::numeric(12,2) AS "refundTotal",
          COALESCE(SUM(amount) FILTER (WHERE status = 'PENDING'), 0)::numeric(12,2) AS "outstandingReceivables"
        FROM billing_payments
      `),
      this.database.query(`
        SELECT p.name AS "planName", COUNT(s.id)::int AS "subscriptionCount",
               COALESCE(SUM(s.amount), 0)::numeric(12,2) AS revenue
        FROM subscription_plans p
        LEFT JOIN organization_subscriptions s ON s.plan_id = p.id AND s.status = 'ACTIVE'
        GROUP BY p.id, p.name ORDER BY revenue DESC
      `),
      this.database.query(`
        SELECT o.name AS "organizationName", COALESCE(SUM(bp.amount), 0)::numeric(12,2) AS revenue,
               COUNT(bp.id)::int AS transactions
        FROM organizations o
        LEFT JOIN billing_payments bp ON bp.organization_id = o.id AND bp.status = 'SUCCESS'
        WHERE o.deleted_at IS NULL
        GROUP BY o.id, o.name ORDER BY revenue DESC LIMIT 15
      `),
      this.database.query(`
        SELECT TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') AS month,
               COALESCE(SUM(amount) FILTER (WHERE status = 'SUCCESS'), 0)::numeric(12,2) AS revenue,
               COUNT(*)::int AS count
        FROM billing_payments
        GROUP BY DATE_TRUNC('month', created_at)
        ORDER BY DATE_TRUNC('month', created_at) DESC LIMIT 12
      `),
    ]);

    return {
      totals: totals.rows[0],
      byPlan: byPlan.rows,
      byOrganization: byOrg.rows,
      monthlyTrend: monthly.rows.reverse(),
    };
  }

  async listModules() {
    const [modules, orgAssignments] = await Promise.all([
      this.database.query(
        `SELECT key, name, category, description, version, is_globally_enabled AS "isGloballyEnabled",
                dependencies, updated_at AS "updatedAt"
         FROM platform_modules ORDER BY category, name`,
      ),
      this.database.query(
        `SELECT om.organization_id AS "organizationId", o.name AS "organizationName",
                om.module_key AS "moduleKey", om.is_enabled AS "isEnabled", om.usage_limit AS "usageLimit"
         FROM organization_modules om
         JOIN organizations o ON o.id = om.organization_id
         WHERE o.deleted_at IS NULL`,
      ),
    ]);
    return { modules: modules.rows, organizationAssignments: orgAssignments.rows };
  }

  async updateModule(key: string, dto: UpdateModuleDto, actor: RequestUser) {
    const res = await this.database.query(
      `UPDATE platform_modules SET
         is_globally_enabled = COALESCE($2, is_globally_enabled),
         version = COALESCE($3, version),
         updated_at = NOW()
       WHERE key = $1 RETURNING key, name, is_globally_enabled AS "isGloballyEnabled", version`,
      [key, dto.isGloballyEnabled ?? null, dto.version ?? null],
    );
    if (!res.rowCount) throw new NotFoundException('Module not found.');
    await this.audit.record(actor, 'PLATFORM_MODULE_UPDATED', 'platform_module', null, { key, ...dto });
    return res.rows[0];
  }

  async setOrganizationModule(orgId: string, moduleKey: string, dto: SetOrgModuleDto, actor: RequestUser) {
    if (dto.isEnabled) {
      const mod = await this.database.query<{ dependencies: string[] }>(
        'SELECT dependencies FROM platform_modules WHERE key = $1',
        [moduleKey],
      );
      if (!mod.rowCount) throw new NotFoundException('Module not found.');
      const deps = mod.rows[0].dependencies ?? [];
      if (deps.length) {
        const disabledDeps = await this.database.query<{ key: string }>(
          `SELECT key FROM platform_modules WHERE key = ANY($1::text[]) AND is_globally_enabled = FALSE`,
          [deps],
        );
        if (disabledDeps.rowCount) {
          throw new ConflictException(`Cannot enable "${moduleKey}" because required dependency "${disabledDeps.rows[0].key}" is globally disabled.`);
        }
      }
    }

    const res = await this.database.query(
      `INSERT INTO organization_modules (organization_id, module_key, is_enabled, usage_limit, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (organization_id, module_key) DO UPDATE SET
         is_enabled = EXCLUDED.is_enabled,
         usage_limit = EXCLUDED.usage_limit,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING organization_id AS "organizationId", module_key AS "moduleKey", is_enabled AS "isEnabled"`,
      [orgId, moduleKey, dto.isEnabled, dto.usageLimit ?? null, actor.id],
    );
    await this.audit.record(actor, 'ORG_MODULE_UPDATED', 'organization', orgId, { moduleKey, isEnabled: dto.isEnabled });
    return res.rows[0];
  }
}
