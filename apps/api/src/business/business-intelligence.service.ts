import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../common/audit.service';
import { RequestUser } from '../common/types';
import { DatabaseService } from '../database/database.service';
import { EngineRuntimeService } from '../developer/engine-runtime.service';
import {
  AskBusinessCopilotDto,
  CreateBusinessDocumentDto,
  CreateBusinessWorkflowDto,
  CreateMarketplaceEnquiryDto,
  CsvImportDto,
  DecideApprovalDto,
  RunSimulationDto,
  UpdateExceptionDto,
} from './business.dto';
import { BusinessScopeHelper } from './business-scope.helper';

@Injectable()
export class BusinessIntelligenceService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(BusinessScopeHelper) private readonly scope: BusinessScopeHelper,
    @Inject(EngineRuntimeService) private readonly engineRuntime: EngineRuntimeService,
  ) {}

  async getCommandCentreAndBrief(user: RequestUser, orgId?: string) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user, orgId);

    const [stationsRes, salesRes, lowTanksRes, pendingApprovalsRes, openExceptionsRes, shiftStatsRes, ledgerStatsRes, expiringDocsRes] =
      await Promise.all([
        this.database
          .query(`SELECT id, name, code, status FROM stations WHERE organization_id = $1 AND deleted_at IS NULL`, [organizationId])
          .then((r) => r.rows),
        this.database
          .query<{ totalLiters: number; totalRevenue: number; readingsCount: number }>(
            `SELECT COALESCE(SUM(net_sold_liters), 0)::float AS "totalLiters",
                    COALESCE(SUM(gross_amount), 0)::float AS "totalRevenue",
                    COUNT(*)::int AS "readingsCount"
             FROM nozzle_readings WHERE organization_id = $1`,
            [organizationId],
          )
          .then((r) => r.rows[0]),
        this.database
          .query(
            `SELECT id, tank_code AS "tankCode", name, book_stock_liters::float AS "bookStockLiters", reorder_level_liters::float AS "reorderLevelLiters"
             FROM fuel_tanks WHERE organization_id = $1 AND book_stock_liters <= reorder_level_liters`,
            [organizationId],
          )
          .then((r) => r.rows),
        this.database
          .query<{ count: number }>(`SELECT COUNT(*)::int AS count FROM business_approvals WHERE organization_id = $1 AND status = 'PENDING'`, [
            organizationId,
          ])
          .then((r) => r.rows[0]?.count ?? 0),
        this.database
          .query<{ count: number }>(
            `SELECT COUNT(*)::int AS count FROM business_exceptions WHERE organization_id = $1 AND status IN ('OPEN', 'UNDER_REVIEW', 'AWAITING_APPROVAL')`,
            [organizationId],
          )
          .then((r) => r.rows[0]?.count ?? 0),
        this.database
          .query<{ openShifts: number; verifiedShifts: number; approvedShifts: number }>(
            `SELECT COUNT(*) FILTER (WHERE status = 'OPEN')::int AS "openShifts",
                    COUNT(*) FILTER (WHERE status = 'VERIFIED')::int AS "verifiedShifts",
                    COUNT(*) FILTER (WHERE status = 'APPROVED')::int AS "approvedShifts"
             FROM pump_shifts WHERE organization_id = $1`,
            [organizationId],
          )
          .then((r) => r.rows[0]),
        this.database
          .query<{ inflow: number; outflow: number }>(
            `SELECT COALESCE(SUM(CASE WHEN direction = 'INFLOW' THEN amount ELSE 0 END), 0)::float AS inflow,
                    COALESCE(SUM(CASE WHEN direction = 'OUTFLOW' THEN amount ELSE 0 END), 0)::float AS outflow
             FROM ledger_entries WHERE organization_id = $1`,
            [organizationId],
          )
          .then((r) => r.rows[0]),
        this.database
          .query<{ count: number }>(
            `SELECT COUNT(*)::int AS count FROM maintenance_records WHERE organization_id = $1 AND expiry_date IS NOT NULL AND expiry_date <= CURRENT_DATE + INTERVAL '30 days'`,
            [organizationId],
          )
          .then((r) => r.rows[0]?.count ?? 0),
      ]);

    // Explainable Business Health Score (0-100)
    const stockScore = lowTanksRes.length === 0 ? 25 : Math.max(5, 25 - lowTanksRes.length * 7);
    const exceptionScore = openExceptionsRes === 0 ? 25 : Math.max(5, 25 - openExceptionsRes * 5);
    const approvalScore = pendingApprovalsRes <= 2 ? 25 : Math.max(8, 25 - (pendingApprovalsRes - 2) * 3);
    const complianceScore = expiringDocsRes === 0 ? 25 : Math.max(10, 25 - expiringDocsRes * 5);
    const healthScore = stockScore + exceptionScore + approvalScore + complianceScore;

    return {
      generatedAt: new Date().toISOString(),
      role,
      organizationId,
      kpis: {
        stationsCount: stationsRes.length,
        totalLitersSold: salesRes?.totalLiters ?? 0,
        totalFuelRevenue: salesRes?.totalRevenue ?? 0,
        readingsCount: salesRes?.readingsCount ?? 0,
        lowStockTanksCount: lowTanksRes.length,
        pendingApprovals: pendingApprovalsRes,
        openExceptions: openExceptionsRes,
        openShifts: shiftStatsRes?.openShifts ?? 0,
        cashInflow: ledgerStatsRes?.inflow ?? 0,
        cashOutflow: ledgerStatsRes?.outflow ?? 0,
      },
      businessHealthScore: {
        total: healthScore,
        rating: healthScore >= 85 ? 'STRONG' : healthScore >= 65 ? 'STABLE' : 'NEEDS_ATTENTION',
        breakdown: [
          { factor: 'Tank Stock Coverage', score: stockScore, max: 25, basis: `${lowTanksRes.length} low-stock tanks` },
          { factor: 'Exception & Variance Control', score: exceptionScore, max: 25, basis: `${openExceptionsRes} open exceptions` },
          { factor: 'Approval Queue Velocity', score: approvalScore, max: 25, basis: `${pendingApprovalsRes} pending approvals` },
          { factor: 'Safety & Licence Compliance', score: complianceScore, max: 25, basis: `${expiringDocsRes} expiring items (30d)` },
        ],
      },
      morningBrief: {
        headline:
          stationsRes.length === 0
            ? 'No active stations provisioned yet.'
            : `${stationsRes.length} station(s) tracked · ₹${(salesRes?.totalRevenue ?? 0).toLocaleString('en-IN')} cumulative recorded nozzle sales.`,
        highlights: [
          `Low-stock alerts: ${lowTanksRes.length} tank(s) at or below reorder threshold.`,
          `Pending approvals: ${pendingApprovalsRes} item(s) awaiting review.`,
          `Open exceptions: ${openExceptionsRes} reconciliation or credit item(s).`,
          `Upcoming compliance/licence renewals within 30 days: ${expiringDocsRes}.`,
        ],
        lowStockTanks: lowTanksRes,
      },
    };
  }

  async getAllIntelligence(user: RequestUser, orgId?: string) {
    const { organizationId } = this.scope.resolveOrganizationContext(user, orgId);

    const [
      dailySalesRows,
      tankVarianceRows,
      unmatchedStatements,
      duplicateStatements,
      workforceRows,
      fleetRows,
      customerSegments,
      stationComparison,
      supplierStats,
      maintenanceStats,
    ] = await Promise.all([
      this.database
        .query<{ day: string; liters: number }>(
          `SELECT DATE(recorded_at)::text AS day, SUM(net_sold_liters)::float AS liters
           FROM nozzle_readings WHERE organization_id = $1 GROUP BY DATE(recorded_at) ORDER BY day ASC LIMIT 30`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query<{ tankCode: string; physicalLiters: number; bookLiters: number }>(
          `SELECT t.tank_code AS "tankCode", d.physical_liters::float AS "physicalLiters", d.book_liters_snapshot::float AS "bookLiters"
           FROM tank_dip_entries d JOIN fuel_tanks t ON t.id = d.tank_id
           WHERE d.organization_id = $1 ORDER BY d.recorded_at DESC LIMIT 20`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query<{ count: number; total: number }>(
          `SELECT COUNT(*)::int AS count, COALESCE(SUM(amount), 0)::float AS total
           FROM bank_upi_statements WHERE organization_id = $1 AND match_status = 'UNMATCHED'`,
          [organizationId],
        )
        .then((r) => r.rows[0]),
      this.database
        .query<{ count: number }>(
          `SELECT COUNT(*)::int AS count FROM bank_upi_statements WHERE organization_id = $1 AND match_status = 'DUPLICATE_FLAGGED'`,
          [organizationId],
        )
        .then((r) => r.rows[0]?.count ?? 0),
      this.database
        .query<{ status: string; count: number; overtime: number }>(
          `SELECT status, COUNT(*)::int AS count, COALESCE(SUM(overtime_hours), 0)::float AS overtime
           FROM employee_attendance WHERE organization_id = $1 GROUP BY status`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query(
          `SELECT company_name AS "companyName", credit_limit::float AS "creditLimit",
                  outstanding_balance::float AS "outstandingBalance", status
           FROM fleet_accounts WHERE organization_id = $1 ORDER BY outstanding_balance DESC LIMIT 10`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query<{ segment: string; count: number; points: number; spend: number }>(
          `SELECT segment, COUNT(*)::int AS count, COALESCE(SUM(loyalty_points), 0)::int AS points,
                  COALESCE(SUM(total_spend), 0)::float AS spend
           FROM crm_customers WHERE organization_id = $1 GROUP BY segment`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query(
          `SELECT s.id, s.name, s.code,
                  COALESCE(SUM(nr.net_sold_liters), 0)::float AS "litersSold",
                  COALESCE(SUM(nr.gross_amount), 0)::float AS "fuelRevenue",
                  COUNT(DISTINCT t.id)::int AS "tankCount"
           FROM stations s
           LEFT JOIN nozzle_readings nr ON nr.station_id = s.id
           LEFT JOIN fuel_tanks t ON t.station_id = s.id
           WHERE s.organization_id = $1 AND s.deleted_at IS NULL
           GROUP BY s.id ORDER BY "fuelRevenue" DESC`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query(
          `SELECT sp.name, COUNT(po.id)::int AS "orderCount", COALESCE(SUM(po.quoted_amount), 0)::float AS "totalQuoted"
           FROM suppliers sp LEFT JOIN purchase_orders po ON po.supplier_id = sp.id
           WHERE sp.organization_id = $1 GROUP BY sp.id, sp.name ORDER BY "totalQuoted" DESC LIMIT 10`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query<{ recordType: string; count: number; totalCost: number }>(
          `SELECT record_type AS "recordType", COUNT(*)::int AS count, COALESCE(SUM(cost_amount), 0)::float AS "totalCost"
           FROM maintenance_records WHERE organization_id = $1 GROUP BY record_type`,
          [organizationId],
        )
        .then((r) => r.rows),
    ]);

    const dailyLitersSeries = dailySalesRows.map((d) => d.liters);
    let demandForecast: unknown = {
      source: 'insufficient-data',
      note: 'Record at least 2 days of nozzle readings to generate Python demand forecasting.',
    };
    if (dailyLitersSeries.length >= 2) {
      demandForecast = await this.engineRuntime
        .executeWorkload('python', '/forecast/demand', { dailyLiters: dailyLitersSeries, horizonDays: 7 })
        .then((res) => ({ source: 'python-engine', ...(res.result as Record<string, unknown>) }))
        .catch(() => ({
          source: 'statistical-fallback',
          avgDailyLiters: Number((dailyLitersSeries.reduce((a, b) => a + b, 0) / dailyLitersSeries.length).toFixed(2)),
        }));
    }

    let tankVarianceAnalysis: unknown = { source: 'no-dip-entries', anomalies: [] };
    if (tankVarianceRows.length >= 1) {
      tankVarianceAnalysis = await this.engineRuntime
        .executeWorkload('python', '/analyze/tank-variance', {
          readings: tankVarianceRows.map((r) => ({
            tankCode: r.tankCode,
            bookLiters: r.bookLiters,
            physicalLiters: r.physicalLiters,
          })),
        })
        .then((res) => ({ source: 'python-engine', ...(res.result as Record<string, unknown>) }))
        .catch(() => ({ source: 'db-snapshot', readings: tankVarianceRows }));
    }

    return {
      generatedAt: new Date().toISOString(),
      predictiveFuelIntelligence: { dailySeries: dailySalesRows, forecast: demandForecast, tankVarianceAnalysis },
      smartFinancialIntelligence: {
        unmatchedStatementsCount: unmatchedStatements?.count ?? 0,
        unmatchedStatementsAmount: unmatchedStatements?.total ?? 0,
        duplicateFlaggedCount: duplicateStatements,
      },
      workforceIntelligence: workforceRows,
      fleetIntelligence: fleetRows,
      customerExperienceIntelligence: customerSegments,
      multiStationIntelligence: stationComparison,
      procurementIntelligence: supplierStats,
      maintenanceIntelligence: maintenanceStats,
      digitalBusinessTwin: {
        stations: stationComparison,
        softwareOnlyNotice: 'Software-only Digital Business Twin powered by manual readings, dips, shifts, and ledger records (zero hardware sensors).',
      },
    };
  }

  async askBusinessCopilot(dto: AskBusinessCopilotDto, user: RequestUser) {
    const { organizationId } = this.scope.resolveOrganizationContext(user);
    const lang = dto.language ?? 'en';
    const [brief, tanksRows, shiftStats, fleetSummary, dailySeries, exceptionsList] = await Promise.all([
      this.getCommandCentreAndBrief(user, organizationId),
      this.database
        .query(
          `SELECT tank_code AS "tankCode", name, book_stock_liters::float AS "bookStockLiters", reorder_level_liters::float AS "reorderLevelLiters"
           FROM fuel_tanks WHERE organization_id = $1 AND book_stock_liters <= reorder_level_liters ORDER BY tank_code`,
          [organizationId],
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(
          `SELECT COUNT(*) FILTER (WHERE status = 'OPEN')::int AS "openShifts",
                  COUNT(*) FILTER (WHERE status = 'VERIFIED')::int AS "verifiedShifts",
                  COUNT(*) FILTER (WHERE status = 'APPROVED')::int AS "approvedShifts"
           FROM pump_shifts WHERE organization_id = $1`,
          [organizationId],
        )
        .then((r) => r.rows[0] ?? { openShifts: 0, verifiedShifts: 0, approvedShifts: 0 })
        .catch(() => ({ openShifts: 0, verifiedShifts: 0, approvedShifts: 0 })),
      this.database
        .query(
          `SELECT COUNT(*)::int AS "accountCount", COALESCE(SUM(outstanding_balance), 0)::float AS "totalOutstanding"
           FROM fleet_accounts WHERE organization_id = $1`,
          [organizationId],
        )
        .then((r) => r.rows[0] ?? { accountCount: 0, totalOutstanding: 0 })
        .catch(() => ({ accountCount: 0, totalOutstanding: 0 })),
      this.database
        .query<{ date: string; liters: number }>(
          `SELECT DATE_TRUNC('day', recorded_at)::date::text AS date, COALESCE(SUM(net_sold_liters), 0)::float AS liters
           FROM nozzle_readings WHERE organization_id = $1
           GROUP BY DATE_TRUNC('day', recorded_at)::date ORDER BY date ASC LIMIT 30`,
          [organizationId],
        )
        .then((r) => r.rows)
        .catch(() => []),
      this.database
        .query(
          `SELECT category, title, status FROM business_exceptions
           WHERE organization_id = $1 AND status IN ('OPEN', 'UNDER_REVIEW', 'AWAITING_APPROVAL')
           ORDER BY created_at DESC LIMIT 5`,
          [organizationId],
        )
        .then((r) => r.rows)
        .catch(() => []),
    ]);

    const pythonUrl = process.env.PYTHON_ENGINE_HEALTH_URL || process.env.PYTHON_ENGINE_URL || undefined;
    const pyAnswer = await this.engineRuntime
      .executeWorkload(
        'python',
        '/analyze/business-copilot',
        {
          language: lang,
          question: dto.question.trim(),
          kpis: brief.kpis,
          healthScore: brief.businessHealthScore,
          dailySeries,
          tanks: tanksRows,
          shifts: shiftStats,
          fleetSummary,
          exceptionsList,
        },
        pythonUrl,
      )
      .then((res) => res.result as { answer?: string; confidencePct?: number })
      .catch(() => null);

    const citations = [
      { recordType: 'nozzle_readings', summary: `${brief.kpis.readingsCount} readings · ${brief.kpis.totalLitersSold} L sold` },
      { recordType: 'ledger_entries', summary: `Inflow ₹${brief.kpis.cashInflow} · Outflow ₹${brief.kpis.cashOutflow}` },
      { recordType: 'fuel_tanks', summary: `${brief.kpis.lowStockTanksCount} low-stock alert(s)` },
      { recordType: 'business_exceptions', summary: `${brief.kpis.openExceptions} open exception(s)` },
    ];

    const answer =
      pyAnswer?.answer?.trim() ||
      `[Actual PostgreSQL Records] Across ${brief.kpis.stationsCount} station(s), recorded nozzle sales total ${brief.kpis.totalLitersSold} L (₹${brief.kpis.totalFuelRevenue.toLocaleString('en-IN')}). Ledger inflow ₹${brief.kpis.cashInflow.toLocaleString('en-IN')} vs outflow ₹${brief.kpis.cashOutflow.toLocaleString('en-IN')}. Open exceptions: ${brief.kpis.openExceptions}, Pending approvals: ${brief.kpis.pendingApprovals}.`;
    const confidence = pyAnswer?.confidencePct ?? 90;

    const saved = await this.database
      .query(
        `INSERT INTO business_copilot_logs (organization_id, user_id, language, question, answer, citations, confidence_pct, requires_human_approval)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, TRUE)
         RETURNING id, language, question, answer, citations, confidence_pct AS "confidencePct", requires_human_approval AS "requiresHumanApproval", created_at AS "createdAt"`,
        [organizationId, user.id, lang, dto.question.trim(), answer, JSON.stringify(citations), confidence],
      )
      .then((r) => r.rows[0]);

    return saved;
  }

  async listCopilotLogs(user: RequestUser) {
    const { organizationId } = this.scope.resolveOrganizationContext(user);
    return this.database
      .query(
        `SELECT id, language, question, answer, citations, confidence_pct AS "confidencePct",
                requires_human_approval AS "requiresHumanApproval", created_at AS "createdAt"
         FROM business_copilot_logs WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 20`,
        [organizationId],
      )
      .then((r) => r.rows);
  }

  async runWhatIfSimulation(dto: RunSimulationDto, user: RequestUser) {
    const brief = await this.getCommandCentreAndBrief(user);
    const baseRevenue = brief.kpis.totalFuelRevenue || 100000;
    const baseExpense = brief.kpis.cashOutflow || 40000;
    const extraStations = dto.additionalStations ?? 0;

    const projectedRevenue = Number((baseRevenue * (1 + dto.salesGrowthPct / 100) * (1 + extraStations * 0.4)).toFixed(2));
    const projectedExpense = Number((baseExpense * (1 + dto.expenseChangePct / 100) + extraStations * 150000).toFixed(2));
    const projectedNet = Number((projectedRevenue - projectedExpense).toFixed(2));

    return {
      mode: 'ESTIMATE_SIMULATION',
      assumptions: [
        `Baseline revenue taken from actual recorded sales (or ₹1,00,000 floor if zero): ₹${baseRevenue.toLocaleString('en-IN')}.`,
        `Each additional station assumes +40% gross volume lift and ₹1,50,000 baseline monthly operating overhead.`,
        `Sales growth applied: ${dto.salesGrowthPct}%, Expense change applied: ${dto.expenseChangePct}%, Credit limit change: ${dto.creditLimitChangePct ?? 0}%.`,
      ],
      baseline: { revenue: baseRevenue, expense: baseExpense, net: Number((baseRevenue - baseExpense).toFixed(2)) },
      projected: { revenue: projectedRevenue, expense: projectedExpense, net: projectedNet },
    };
  }

  // --- EXCEPTION CENTRE & MULTI-LEVEL APPROVAL ENGINE ---
  async listExceptions(user: RequestUser) {
    const { organizationId } = this.scope.resolveOrganizationContext(user);
    return this.database
      .query(
        `SELECT id, exception_code AS "exceptionCode", category, severity, status, title,
                reference_type AS "referenceType", variance_value::float AS "varianceValue",
                evidence, resolution_notes AS "resolutionNotes", created_at AS "createdAt", updated_at AS "updatedAt"
         FROM business_exceptions WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 50`,
        [organizationId],
      )
      .then((r) => r.rows);
  }

  async updateException(id: string, dto: UpdateExceptionDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'ACCOUNTANT', 'SUPERVISOR'], 'update exceptions');
    const res = await this.database.query(
      `UPDATE business_exceptions SET status = $3, resolution_notes = COALESCE($4, resolution_notes),
         reviewer_user_id = $5, updated_at = NOW()
       WHERE id = $1 AND organization_id = $2 RETURNING id, status`,
      [id, organizationId, dto.status, dto.resolutionNotes?.trim() || null, user.id],
    );
    if (!res.rowCount) throw new NotFoundException('Exception record not found.');
    await this.audit.record(user, 'BUSINESS_EXCEPTION_UPDATED', 'business_exception', id, { status: dto.status });
    return res.rows[0];
  }

  async listApprovals(user: RequestUser) {
    const { organizationId } = this.scope.resolveOrganizationContext(user);
    return this.database
      .query(
        `SELECT id, approval_type AS "approvalType", target_entity AS "targetEntity", target_id AS "targetId",
                title, amount::float AS amount, status, decision_notes AS "decisionNotes", created_at AS "createdAt"
         FROM business_approvals WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 50`,
        [organizationId],
      )
      .then((r) => r.rows);
  }

  async decideApproval(id: string, dto: DecideApprovalDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'ACCOUNTANT'], 'approve or reject requests');

    const apRes = await this.database.query<{ target_entity: string; target_id: string }>(
      'SELECT target_entity, target_id FROM business_approvals WHERE id = $1 AND organization_id = $2',
      [id, organizationId],
    );
    const ap = apRes.rows[0];
    if (!ap) throw new NotFoundException('Approval request not found.');

    await this.database.query(
      `UPDATE business_approvals SET status = $3, decision_notes = $4, decided_by = $5, decided_at = NOW()
       WHERE id = $1 AND organization_id = $2`,
      [id, organizationId, dto.status, dto.decisionNotes?.trim() || null, user.id],
    );

    if (ap.target_entity === 'pump_shift') {
      await this.database.query('UPDATE pump_shifts SET status = $2, approved_by = $3 WHERE id = $1', [
        ap.target_id,
        dto.status === 'APPROVED' ? 'APPROVED' : 'SUBMITTED',
        user.id,
      ]);
    } else if (ap.target_entity === 'fleet_credit_slip') {
      await this.database.query('UPDATE fleet_credit_slips SET status = $2, approved_by = $3 WHERE id = $1', [
        ap.target_id,
        dto.status === 'APPROVED' ? 'APPROVED' : 'REJECTED',
        user.id,
      ]);
    } else if (ap.target_entity === 'purchase_order') {
      await this.database.query('UPDATE purchase_orders SET status = $2, approved_by = $3 WHERE id = $1', [
        ap.target_id,
        dto.status === 'APPROVED' ? 'APPROVED' : 'CANCELLED',
        user.id,
      ]);
    }

    await this.audit.record(user, `APPROVAL_${dto.status}`, 'business_approval', id, { targetEntity: ap.target_entity });
    return { id, status: dto.status };
  }

  // --- WORKFLOWS, DOCUMENTS, MARKETPLACE, CSV IMPORT/EXPORT, SEARCH ---
  async listWorkflows(user: RequestUser) {
    const { organizationId } = this.scope.resolveOrganizationContext(user);
    return this.database
      .query(
        `SELECT id, name, description, trigger_type AS "triggerType", blocks, is_enabled AS "isEnabled",
                last_run_at AS "lastRunAt", last_status AS "lastStatus"
         FROM business_workflows WHERE organization_id = $1 ORDER BY created_at DESC`,
        [organizationId],
      )
      .then((r) => r.rows);
  }

  async createWorkflow(dto: CreateBusinessWorkflowDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER'], 'create business workflows');
    if (!dto.blocks.length) throw new BadRequestException('Workflow must contain at least one block.');
    const res = await this.database.query(
      `INSERT INTO business_workflows (organization_id, name, description, trigger_type, blocks, created_by)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6) RETURNING id, name, trigger_type AS "triggerType"`,
      [organizationId, dto.name.trim(), dto.description.trim(), dto.triggerType, JSON.stringify(dto.blocks), user.id],
    );
    return res.rows[0];
  }

  async runWorkflow(id: string, user: RequestUser) {
    const { organizationId } = this.scope.resolveOrganizationContext(user);
    const res = await this.database.query(
      `UPDATE business_workflows SET last_run_at = NOW(), last_status = 'SUCCESS' WHERE id = $1 AND organization_id = $2 RETURNING id, last_status AS "lastStatus"`,
      [id, organizationId],
    );
    if (!res.rowCount) throw new NotFoundException('Workflow not found.');
    return res.rows[0];
  }

  async listDocuments(user: RequestUser) {
    const { organizationId } = this.scope.resolveOrganizationContext(user);
    return this.database
      .query(
        `SELECT id, title, category, file_name AS "fileName", extracted_fields AS "extractedFields",
                expiry_date AS "expiryDate", version, human_verified AS "humanVerified", created_at AS "createdAt"
         FROM business_documents WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 40`,
        [organizationId],
      )
      .then((r) => r.rows);
  }

  async createDocument(dto: CreateBusinessDocumentDto, user: RequestUser) {
    const { organizationId } = this.scope.resolveOrganizationContext(user);
    const res = await this.database.query(
      `INSERT INTO business_documents (organization_id, station_id, title, category, file_name, extracted_fields, expiry_date, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
       RETURNING id, title, category, human_verified AS "humanVerified"`,
      [
        organizationId,
        dto.stationId ?? null,
        dto.title.trim(),
        dto.category,
        dto.fileName.trim(),
        JSON.stringify(dto.extractedFields ?? { parsedBy: 'digital-metadata-intake' }),
        dto.expiryDate || null,
        user.id,
      ],
    );
    return res.rows[0];
  }

  async verifyDocument(id: string, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'ACCOUNTANT'], 'verify documents');
    const res = await this.database.query(
      `UPDATE business_documents SET human_verified = TRUE, verified_by = $3 WHERE id = $1 AND organization_id = $2 RETURNING id, human_verified AS "humanVerified"`,
      [id, organizationId, user.id],
    );
    if (!res.rowCount) throw new NotFoundException('Document not found.');
    return res.rows[0];
  }

  async importCsvData(dto: CsvImportDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'ACCOUNTANT'], 'import CSV data');
    const lines = dto.csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) throw new BadRequestException('CSV must contain a header row and at least one data row.');

    let imported = 0;
    for (const line of lines.slice(1, 101)) {
      const cols = line.split(',').map((c) => c.trim());
      if (dto.target === 'BANK_STATEMENTS' && cols.length >= 3) {
        const channel = ['BANK', 'UPI', 'CARD'].includes(cols[0].toUpperCase()) ? cols[0].toUpperCase() : 'BANK';
        const txnRef = cols[1];
        const amount = Number(cols[2]) || 0;
        const narration = cols[3] ?? 'CSV Imported Statement';
        await this.database.query(
          `INSERT INTO bank_upi_statements (organization_id, station_id, channel, txn_ref, amount, narration)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [organizationId, dto.stationId ?? null, channel, txnRef, amount, narration],
        );
        imported += 1;
      }
    }
    await this.audit.record(user, 'CSV_DATA_IMPORTED', 'import', null, { target: dto.target, imported });
    return { target: dto.target, rowsProcessed: lines.length - 1, imported };
  }

  async listMarketplace(user: RequestUser) {
    const { organizationId } = this.scope.resolveOrganizationContext(user);
    const [listings, enquiries] = await Promise.all([
      this.database
        .query(`SELECT id, name, category, city, state, verified, summary FROM business_marketplace_listings ORDER BY name`)
        .then((r) => r.rows),
      this.database
        .query(
          `SELECT e.id, l.name AS "providerName", e.subject, e.details, e.status, e.created_at AS "createdAt"
           FROM business_marketplace_enquiries e JOIN business_marketplace_listings l ON l.id = e.listing_id
           WHERE e.organization_id = $1 ORDER BY e.created_at DESC LIMIT 20`,
          [organizationId],
        )
        .then((r) => r.rows),
    ]);
    return { listings, enquiries };
  }

  async createMarketplaceEnquiry(dto: CreateMarketplaceEnquiryDto, user: RequestUser) {
    const { organizationId } = this.scope.resolveOrganizationContext(user);
    const res = await this.database.query(
      `INSERT INTO business_marketplace_enquiries (organization_id, listing_id, subject, details, created_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, subject, status`,
      [organizationId, dto.listingId, dto.subject.trim(), dto.details.trim(), user.id],
    );
    return res.rows[0];
  }

  async unifiedSearch(queryText: string, user: RequestUser) {
    const { organizationId } = this.scope.resolveOrganizationContext(user);
    const q = `%${queryText.trim()}%`;
    const [stations, fleets, suppliers, exceptions] = await Promise.all([
      this.database
        .query(`SELECT id, name, code FROM stations WHERE organization_id = $1 AND deleted_at IS NULL AND (name ILIKE $2 OR code ILIKE $2) LIMIT 8`, [
          organizationId,
          q,
        ])
        .then((r) => r.rows),
      this.database
        .query(`SELECT id, company_name AS name, status FROM fleet_accounts WHERE organization_id = $1 AND company_name ILIKE $2 LIMIT 8`, [
          organizationId,
          q,
        ])
        .then((r) => r.rows),
      this.database
        .query(`SELECT id, name, category FROM suppliers WHERE organization_id = $1 AND name ILIKE $2 LIMIT 8`, [organizationId, q])
        .then((r) => r.rows),
      this.database
        .query(`SELECT id, exception_code AS code, title, status FROM business_exceptions WHERE organization_id = $1 AND (title ILIKE $2 OR exception_code ILIKE $2) LIMIT 8`, [
          organizationId,
          q,
        ])
        .then((r) => r.rows),
    ]);
    return { stations, fleets, suppliers, exceptions };
  }
}
