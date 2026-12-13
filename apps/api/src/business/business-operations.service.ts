import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { AuditService } from '../common/audit.service';
import { RequestUser } from '../common/types';
import { DatabaseService } from '../database/database.service';
import { FirebaseService } from '../firebase/firebase.service';
import {
  CreateCrmCustomerDto,
  CreateCrmEngagementDto,
  CreateEmployeeDto,
  CreateFleetAccountDto,
  CreateFleetSlipDto,
  CreateFleetVehicleDto,
  CreateFuelProductDto,
  CreateLedgerEntryDto,
  CreateMaintenanceRecordDto,
  CreateNozzleDto,
  CreatePurchaseOrderDto,
  CreateStoreProductDto,
  CreateSupplierDto,
  CreateTankDto,
  ImportStatementRowDto,
  InviteStaffAccountDto,
  OpenShiftDto,
  RecordAttendanceDto,
  RecordNozzleReadingDto,
  RecordTankDipDto,
  RecordTankerDeliveryDto,
  SettleShiftDto,
  UpdateFuelPriceDto,
} from './business.dto';
import { BusinessScopeHelper } from './business-scope.helper';

@Injectable()
export class BusinessOperationsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(BusinessScopeHelper) private readonly scope: BusinessScopeHelper,
    @Optional() @Inject(FirebaseService) private readonly firebase?: FirebaseService,
  ) {}

  async getStationsForUser(user: RequestUser, orgId?: string) {
    const { organizationId } = this.scope.resolveOrganizationContext(user, orgId);
    return this.database
      .query(
        `SELECT id, organization_id AS "organizationId", name, code, address, state, city, status
         FROM stations WHERE organization_id = $1 AND deleted_at IS NULL ORDER BY name`,
        [organizationId],
      )
      .then((r) => r.rows);
  }

  // --- 1. FUEL OPERATIONS (Manual totalizer & pricing) ---
  async getFuelOverview(user: RequestUser, orgId?: string) {
    const { organizationId } = this.scope.resolveOrganizationContext(user, orgId);
    const [products, nozzles, readings, priceHistory] = await Promise.all([
      this.database
        .query(
          `SELECT p.id, p.station_id AS "stationId", s.name AS "stationName", p.code, p.name, p.category,
                  p.unit, p.current_price::float AS "currentPrice", p.gst_rate_pct::float AS "gstRatePct", p.is_active AS "isActive"
           FROM fuel_products p JOIN stations s ON s.id = p.station_id
           WHERE p.organization_id = $1 ORDER BY s.name, p.name`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query(
          `SELECT n.id, n.station_id AS "stationId", s.name AS "stationName", n.fuel_product_id AS "fuelProductId",
                  p.name AS "fuelName", p.current_price::float AS "unitPrice", n.dispenser_code AS "dispenserCode",
                  n.nozzle_code AS "nozzleCode", n.current_totalizer::float AS "currentTotalizer", n.status
           FROM fuel_nozzles n
           JOIN fuel_products p ON p.id = n.fuel_product_id
           JOIN stations s ON s.id = n.station_id
           WHERE n.organization_id = $1 ORDER BY s.name, n.dispenser_code, n.nozzle_code`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query(
          `SELECT r.id, s.name AS "stationName", n.dispenser_code AS "dispenserCode", n.nozzle_code AS "nozzleCode",
                  p.name AS "fuelName", r.opening_reading::float AS "openingReading", r.closing_reading::float AS "closingReading",
                  r.test_liters::float AS "testLiters", r.self_use_liters::float AS "selfUseLiters",
                  r.net_sold_liters::float AS "netSoldLiters", r.unit_price::float AS "unitPrice",
                  r.gross_amount::float AS "grossAmount", r.entry_source AS "entrySource", r.recorded_at AS "recordedAt"
           FROM nozzle_readings r
           JOIN fuel_nozzles n ON n.id = r.nozzle_id
           JOIN fuel_products p ON p.id = n.fuel_product_id
           JOIN stations s ON s.id = r.station_id
           WHERE r.organization_id = $1 ORDER BY r.recorded_at DESC LIMIT 40`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query(
          `SELECT h.id, p.name AS "fuelName", h.previous_price::float AS "previousPrice", h.new_price::float AS "newPrice",
                  h.effective_from AS "effectiveFrom", h.reason
           FROM fuel_price_history h JOIN fuel_products p ON p.id = h.fuel_product_id
           WHERE p.organization_id = $1 ORDER BY h.effective_from DESC LIMIT 20`,
          [organizationId],
        )
        .then((r) => r.rows),
    ]);
    return { products, nozzles, readings, priceHistory };
  }

  async createFuelProduct(dto: CreateFuelProductDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER'], 'create fuel products');
    await this.scope.verifyStationInOrg(this.database, organizationId, dto.stationId);

    const res = await this.database.query(
      `INSERT INTO fuel_products (organization_id, station_id, code, name, category, current_price, gst_rate_pct)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, code, name, category, current_price::float AS "currentPrice"`,
      [organizationId, dto.stationId, dto.code.trim().toUpperCase(), dto.name.trim(), dto.category, dto.currentPrice, dto.gstRatePct ?? 0],
    );
    await this.database.query(
      `INSERT INTO fuel_price_history (fuel_product_id, previous_price, new_price, changed_by, reason)
       VALUES ($1, NULL, $2, $3, 'Initial rate configuration')`,
      [res.rows[0].id, dto.currentPrice, user.id],
    );
    await this.audit.record(user, 'FUEL_PRODUCT_CREATED', 'fuel_product', res.rows[0].id as string, { code: dto.code });
    return res.rows[0];
  }

  async updateFuelPrice(id: string, dto: UpdateFuelPriceDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER'], 'update fuel pricing');

    const current = await this.database.query<{ current_price: string }>(
      'SELECT current_price FROM fuel_products WHERE id = $1 AND organization_id = $2',
      [id, organizationId],
    );
    if (!current.rowCount) throw new NotFoundException('Fuel product not found.');

    await this.database.query(
      'UPDATE fuel_products SET current_price = $2, updated_at = NOW() WHERE id = $1',
      [id, dto.newPrice],
    );
    await this.database.query(
      `INSERT INTO fuel_price_history (fuel_product_id, previous_price, new_price, changed_by, reason)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, Number(current.rows[0].current_price), dto.newPrice, user.id, dto.reason?.trim() || 'Manual rate revision'],
    );
    await this.audit.record(user, 'FUEL_PRICE_UPDATED', 'fuel_product', id, { newPrice: dto.newPrice });
    return { id, newPrice: dto.newPrice };
  }

  async createNozzle(dto: CreateNozzleDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'SUPERVISOR'], 'add dispenser nozzles');
    await this.scope.verifyStationInOrg(this.database, organizationId, dto.stationId);

    const res = await this.database.query(
      `INSERT INTO fuel_nozzles (organization_id, station_id, fuel_product_id, dispenser_code, nozzle_code, current_totalizer)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, dispenser_code AS "dispenserCode", nozzle_code AS "nozzleCode", current_totalizer::float AS "currentTotalizer"`,
      [organizationId, dto.stationId, dto.fuelProductId, dto.dispenserCode.trim().toUpperCase(), dto.nozzleCode.trim().toUpperCase(), dto.initialTotalizer ?? 0],
    );
    await this.audit.record(user, 'NOZZLE_CREATED', 'fuel_nozzle', res.rows[0].id as string, { nozzleCode: dto.nozzleCode });
    return res.rows[0];
  }

  async recordNozzleReading(dto: RecordNozzleReadingDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'SUPERVISOR', 'ATTENDANT'], 'record nozzle readings');

    if (dto.clientIdempotencyKey) {
      const existing = await this.database.query(
        'SELECT id, net_sold_liters::float AS "netSoldLiters", gross_amount::float AS "grossAmount" FROM nozzle_readings WHERE client_idempotency_key = $1',
        [dto.clientIdempotencyKey],
      );
      if (existing.rowCount) return existing.rows[0];
    }

    if (dto.closingReading < dto.openingReading) {
      throw new BadRequestException('Closing totalizer reading cannot be less than opening reading.');
    }
    const nozzleRes = await this.database.query<{
      id: string;
      station_id: string;
      fuel_product_id: string;
      current_price: string;
    }>(
      `SELECT n.id, n.station_id, n.fuel_product_id, p.current_price
       FROM fuel_nozzles n JOIN fuel_products p ON p.id = n.fuel_product_id
       WHERE n.id = $1 AND n.organization_id = $2`,
      [dto.nozzleId, organizationId],
    );
    const nozzle = nozzleRes.rows[0];
    if (!nozzle) throw new NotFoundException('Nozzle not found in your organisation.');

    const testLiters = dto.testLiters ?? 0;
    const selfUse = dto.selfUseLiters ?? 0;
    const netSold = Math.max(0, Number((dto.closingReading - dto.openingReading - testLiters - selfUse).toFixed(3)));
    const unitPrice = Number(nozzle.current_price);
    const grossAmount = Number((netSold * unitPrice).toFixed(2));

    const res = await this.database.transaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO nozzle_readings
           (organization_id, station_id, nozzle_id, shift_id, opening_reading, closing_reading, test_liters, self_use_liters,
            net_sold_liters, unit_price, gross_amount, entry_source, client_idempotency_key, recorded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING id, net_sold_liters::float AS "netSoldLiters", gross_amount::float AS "grossAmount", recorded_at AS "recordedAt"`,
        [
          organizationId,
          nozzle.station_id,
          nozzle.id,
          dto.shiftId ?? null,
          dto.openingReading,
          dto.closingReading,
          testLiters,
          selfUse,
          netSold,
          unitPrice,
          grossAmount,
          dto.entrySource ?? 'MANUAL',
          dto.clientIdempotencyKey ?? null,
          user.id,
        ],
      );
      await client.query('UPDATE fuel_nozzles SET current_totalizer = $2 WHERE id = $1', [nozzle.id, dto.closingReading]);
      await client.query(
        `UPDATE fuel_tanks SET book_stock_liters = GREATEST(0, book_stock_liters - $2), updated_at = NOW()
         WHERE station_id = $1 AND fuel_product_id = $3`,
        [nozzle.station_id, netSold, nozzle.fuel_product_id],
      );
      if (dto.shiftId) {
        await client.query(
          'UPDATE pump_shifts SET expected_sales_total = expected_sales_total + $2 WHERE id = $1 AND organization_id = $3',
          [dto.shiftId, grossAmount, organizationId],
        );
      }
      return inserted.rows[0];
    });

    await this.audit.record(user, 'NOZZLE_READING_RECORDED', 'nozzle_reading', res.id as string, { netSold, grossAmount });
    return res;
  }

  // --- 2. TANK & INVENTORY (Manual dip, density, temperature, deliveries) ---
  async getTanksOverview(user: RequestUser, orgId?: string) {
    const { organizationId } = this.scope.resolveOrganizationContext(user, orgId);
    const [tanks, dips, deliveries] = await Promise.all([
      this.database
        .query(
          `SELECT t.id, t.station_id AS "stationId", s.name AS "stationName", t.tank_code AS "tankCode", t.name,
                  p.name AS "fuelName", t.capacity_liters::float AS "capacityLiters",
                  t.book_stock_liters::float AS "bookStockLiters", t.reorder_level_liters::float AS "reorderLevelLiters",
                  t.calibration_chart_notes AS "calibrationChartNotes", t.status
           FROM fuel_tanks t
           JOIN stations s ON s.id = t.station_id
           JOIN fuel_products p ON p.id = t.fuel_product_id
           WHERE t.organization_id = $1 ORDER BY s.name, t.tank_code`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query(
          `SELECT d.id, t.tank_code AS "tankCode", t.name AS "tankName", d.dip_mm::float AS "dipMm",
                  d.physical_liters::float AS "physicalLiters", d.book_liters_snapshot::float AS "bookLitersSnapshot",
                  d.variance_liters::float AS "varianceLiters", d.density_kg_m3::float AS "densityKgM3",
                  d.temperature_c::float AS "temperatureC", d.notes, d.recorded_at AS "recordedAt"
           FROM tank_dip_entries d JOIN fuel_tanks t ON t.id = d.tank_id
           WHERE d.organization_id = $1 ORDER BY d.recorded_at DESC LIMIT 30`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query(
          `SELECT dl.id, t.tank_code AS "tankCode", dl.invoice_number AS "invoiceNumber", dl.vehicle_number AS "vehicleNumber",
                  dl.quantity_liters::float AS "quantityLiters", dl.density_kg_m3::float AS "densityKgM3",
                  dl.temperature_c::float AS "temperatureC", dl.invoice_amount::float AS "invoiceAmount", dl.delivered_at AS "deliveredAt"
           FROM tanker_deliveries dl JOIN fuel_tanks t ON t.id = dl.tank_id
           WHERE dl.organization_id = $1 ORDER BY dl.delivered_at DESC LIMIT 30`,
          [organizationId],
        )
        .then((r) => r.rows),
    ]);
    return { tanks, dips, deliveries };
  }

  async createTank(dto: CreateTankDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER'], 'create tanks');
    await this.scope.verifyStationInOrg(this.database, organizationId, dto.stationId);

    const stock = dto.openingStockLiters ?? 0;
    const res = await this.database.query(
      `INSERT INTO fuel_tanks
         (organization_id, station_id, fuel_product_id, tank_code, name, capacity_liters, opening_stock_liters, book_stock_liters, reorder_level_liters, calibration_chart_notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $7, $8, $9)
       RETURNING id, tank_code AS "tankCode", name, book_stock_liters::float AS "bookStockLiters"`,
      [
        organizationId,
        dto.stationId,
        dto.fuelProductId,
        dto.tankCode.trim().toUpperCase(),
        dto.name.trim(),
        dto.capacityLiters,
        stock,
        dto.reorderLevelLiters ?? 2000,
        dto.calibrationChartNotes?.trim() || null,
      ],
    );
    await this.audit.record(user, 'TANK_CREATED', 'fuel_tank', res.rows[0].id as string, { tankCode: dto.tankCode });
    return res.rows[0];
  }

  async recordTankDip(dto: RecordTankDipDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'SUPERVISOR'], 'record physical dip entries');

    const tankRes = await this.database.query<{ id: string; station_id: string; tank_code: string; book_stock_liters: string }>(
      'SELECT id, station_id, tank_code, book_stock_liters FROM fuel_tanks WHERE id = $1 AND organization_id = $2',
      [dto.tankId, organizationId],
    );
    const tank = tankRes.rows[0];
    if (!tank) throw new NotFoundException('Tank not found.');

    const book = Number(tank.book_stock_liters);
    const variance = Number((dto.physicalLiters - book).toFixed(2));

    const res = await this.database.query(
      `INSERT INTO tank_dip_entries
         (organization_id, station_id, tank_id, dip_mm, physical_liters, book_liters_snapshot, variance_liters, density_kg_m3, temperature_c, notes, recorded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id, variance_liters::float AS "varianceLiters", recorded_at AS "recordedAt"`,
      [
        organizationId,
        tank.station_id,
        tank.id,
        dto.dipMm ?? null,
        dto.physicalLiters,
        book,
        variance,
        dto.densityKgM3 ?? null,
        dto.temperatureC ?? null,
        dto.notes?.trim() || null,
        user.id,
      ],
    );

    // Non-accusatory exception logging when physical vs book variance exceeds 100L
    if (Math.abs(variance) >= 100) {
      const code = `EXC-STK-${Date.now().toString(36).toUpperCase()}`;
      await this.database.query(
        `INSERT INTO business_exceptions (exception_code, organization_id, station_id, category, severity, status, title, reference_type, reference_id, variance_value, evidence)
         VALUES ($1, $2, $3, 'STOCK_VARIANCE', $4, 'OPEN', $5, 'tank_dip_entry', $6, $7, $8::jsonb)`,
        [
          code,
          organizationId,
          tank.station_id,
          Math.abs(variance) > 300 ? 'HIGH' : 'MEDIUM',
          `Tank ${tank.tank_code} book vs physical reconciliation variance (${variance} L)`,
          res.rows[0].id,
          variance,
          JSON.stringify({ bookLiters: book, physicalLiters: dto.physicalLiters, densityKgM3: dto.densityKgM3 ?? null, temperatureC: dto.temperatureC ?? null }),
        ],
      );
    }

    await this.audit.record(user, 'TANK_DIP_RECORDED', 'tank_dip_entry', res.rows[0].id as string, { variance });
    return res.rows[0];
  }

  async recordTankerDelivery(dto: RecordTankerDeliveryDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'SUPERVISOR'], 'record tanker deliveries');

    const tankRes = await this.database.query<{ id: string; station_id: string }>(
      'SELECT id, station_id FROM fuel_tanks WHERE id = $1 AND organization_id = $2',
      [dto.tankId, organizationId],
    );
    const tank = tankRes.rows[0];
    if (!tank) throw new NotFoundException('Tank not found.');

    const res = await this.database.transaction(async (client) => {
      const del = await client.query(
        `INSERT INTO tanker_deliveries
           (organization_id, station_id, tank_id, supplier_id, invoice_number, vehicle_number, quantity_liters, density_kg_m3, temperature_c, invoice_amount, recorded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id, quantity_liters::float AS "quantityLiters", delivered_at AS "deliveredAt"`,
        [
          organizationId,
          tank.station_id,
          tank.id,
          dto.supplierId ?? null,
          dto.invoiceNumber.trim(),
          dto.vehicleNumber?.trim() || null,
          dto.quantityLiters,
          dto.densityKgM3 ?? null,
          dto.temperatureC ?? null,
          dto.invoiceAmount ?? 0,
          user.id,
        ],
      );
      await client.query('UPDATE fuel_tanks SET book_stock_liters = book_stock_liters + $2, updated_at = NOW() WHERE id = $1', [
        tank.id,
        dto.quantityLiters,
      ]);
      return del.rows[0];
    });
    await this.audit.record(user, 'TANKER_DELIVERY_RECORDED', 'tanker_delivery', res.id as string, { liters: dto.quantityLiters });
    return res;
  }

  // --- 3. SHIFT MANAGEMENT ---
  async listShifts(user: RequestUser, orgId?: string) {
    const { organizationId } = this.scope.resolveOrganizationContext(user, orgId);
    return this.database
      .query(
        `SELECT sh.id, sh.station_id AS "stationId", s.name AS "stationName", sh.shift_name AS "shiftName",
                sh.shift_date AS "shiftDate", sh.status, sh.cash_collected::float AS "cashCollected",
                sh.upi_collected::float AS "upiCollected", sh.card_collected::float AS "cardCollected",
                sh.credit_collected::float AS "creditCollected", sh.expense_total::float AS "expenseTotal",
                sh.expected_sales_total::float AS "expectedSalesTotal", sh.variance_amount::float AS "varianceAmount",
                sh.handover_notes AS "handoverNotes", sh.opened_at AS "openedAt", sh.closed_at AS "closedAt"
         FROM pump_shifts sh JOIN stations s ON s.id = sh.station_id
         WHERE sh.organization_id = $1 ORDER BY sh.opened_at DESC LIMIT 40`,
        [organizationId],
      )
      .then((r) => r.rows);
  }

  async openShift(dto: OpenShiftDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'SUPERVISOR'], 'open shifts');
    await this.scope.verifyStationInOrg(this.database, organizationId, dto.stationId);

    const res = await this.database.query(
      `INSERT INTO pump_shifts (organization_id, station_id, shift_name, handover_notes, opened_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, shift_name AS "shiftName", status, opened_at AS "openedAt"`,
      [organizationId, dto.stationId, dto.shiftName, dto.handoverNotes?.trim() || null, user.id],
    );
    await this.audit.record(user, 'SHIFT_OPENED', 'pump_shift', res.rows[0].id as string, { shiftName: dto.shiftName });
    return res.rows[0];
  }

  async settleShift(id: string, dto: SettleShiftDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'SUPERVISOR', 'ACCOUNTANT'], 'settle or verify shifts');

    const shRes = await this.database.query<{ id: string; station_id: string; expected_sales_total: string }>(
      'SELECT id, station_id, expected_sales_total FROM pump_shifts WHERE id = $1 AND organization_id = $2',
      [id, organizationId],
    );
    const sh = shRes.rows[0];
    if (!sh) throw new NotFoundException('Shift not found.');

    const expenses = dto.expenseTotal ?? 0;
    const totalAccounted = dto.cashCollected + dto.upiCollected + dto.cardCollected + dto.creditCollected + expenses;
    const expected = Number(sh.expected_sales_total);
    const variance = Number((totalAccounted - expected).toFixed(2));
    const status = dto.nextStatus ?? (role === 'OWNER' ? 'APPROVED' : role === 'SUPERVISOR' ? 'VERIFIED' : 'SUBMITTED');

    const res = await this.database.query(
      `UPDATE pump_shifts SET
         cash_collected = $2, upi_collected = $3, card_collected = $4, credit_collected = $5,
         expense_total = $6, variance_amount = $7, handover_notes = COALESCE($8, handover_notes),
         status = $9,
         verified_by = CASE WHEN $9 IN ('VERIFIED', 'APPROVED') THEN $10 ELSE verified_by END,
         approved_by = CASE WHEN $9 = 'APPROVED' THEN $10 ELSE approved_by END,
         closed_at = NOW()
       WHERE id = $1
       RETURNING id, status, variance_amount::float AS "varianceAmount", closed_at AS "closedAt"`,
      [
        id,
        dto.cashCollected,
        dto.upiCollected,
        dto.cardCollected,
        dto.creditCollected,
        expenses,
        variance,
        dto.handoverNotes?.trim() || null,
        status,
        user.id,
      ],
    );

    if (status === 'SUBMITTED' || status === 'VERIFIED') {
      await this.database.query(
        `INSERT INTO business_approvals (organization_id, station_id, approval_type, target_entity, target_id, title, amount, requested_by, payload)
         VALUES ($1, $2, 'SHIFT_SETTLEMENT', 'pump_shift', $3, $4, $5, $6, $7::jsonb)`,
        [
          organizationId,
          sh.station_id,
          id,
          `Shift Settlement Verification (Variance ₹${variance})`,
          totalAccounted,
          user.id,
          JSON.stringify({ expected, totalAccounted, variance }),
        ],
      );
    }

    if (Math.abs(variance) >= 200) {
      const code = `EXC-CSH-${Date.now().toString(36).toUpperCase()}`;
      await this.database.query(
        `INSERT INTO business_exceptions (exception_code, organization_id, station_id, category, severity, status, title, reference_type, reference_id, variance_value, evidence)
         VALUES ($1, $2, $3, 'CASH_VARIANCE', $4, 'OPEN', $5, 'pump_shift', $6, $7, $8::jsonb)`,
        [
          code,
          organizationId,
          sh.station_id,
          Math.abs(variance) >= 1000 ? 'HIGH' : 'MEDIUM',
          `Shift settlement variance of ₹${variance} queued for reconciliation`,
          id,
          variance,
          JSON.stringify({ expectedSales: expected, accountedTotal: totalAccounted }),
        ],
      );
    }

    await this.audit.record(user, 'SHIFT_SETTLED', 'pump_shift', id, { status, variance });
    return res.rows[0];
  }

  // --- 4. FINANCE & ACCOUNTING ERP (Reversal-safe) ---
  async getFinanceOverview(user: RequestUser, orgId?: string) {
    const { organizationId } = this.scope.resolveOrganizationContext(user, orgId);
    const [entries, statements, summaryRes] = await Promise.all([
      this.database
        .query(
          `SELECT id, register_type AS "registerType", direction, account_name AS "accountName",
                  counterparty_name AS "counterpartyName", amount::float AS amount, gst_amount::float AS "gstAmount",
                  payment_mode AS "paymentMode", reference_code AS "referenceCode", description,
                  is_reconciled AS "isReconciled", is_reversal AS "isReversal", approval_status AS "approvalStatus",
                  entry_date AS "entryDate"
           FROM ledger_entries WHERE organization_id = $1 ORDER BY entry_date DESC, created_at DESC LIMIT 60`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query(
          `SELECT id, channel, txn_ref AS "txnRef", txn_date AS "txnDate", amount::float AS amount,
                  narration, match_status AS "matchStatus"
           FROM bank_upi_statements WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 40`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query<{ inflow: number; outflow: number; gstTotal: number }>(
          `SELECT COALESCE(SUM(CASE WHEN direction = 'INFLOW' THEN amount ELSE 0 END), 0)::float AS inflow,
                  COALESCE(SUM(CASE WHEN direction = 'OUTFLOW' THEN amount ELSE 0 END), 0)::float AS outflow,
                  COALESCE(SUM(gst_amount), 0)::float AS "gstTotal"
           FROM ledger_entries WHERE organization_id = $1 AND approval_status = 'APPROVED'`,
          [organizationId],
        )
        .then((r) => r.rows[0]),
    ]);
    return {
      summary: {
        totalInflow: summaryRes?.inflow ?? 0,
        totalOutflow: summaryRes?.outflow ?? 0,
        netCashFlow: Number(((summaryRes?.inflow ?? 0) - (summaryRes?.outflow ?? 0)).toFixed(2)),
        gstTotal: summaryRes?.gstTotal ?? 0,
      },
      entries,
      statements,
    };
  }

  async createLedgerEntry(dto: CreateLedgerEntryDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'ACCOUNTANT'], 'post ledger entries');
    if (dto.stationId) await this.scope.verifyStationInOrg(this.database, organizationId, dto.stationId);

    const res = await this.database.query(
      `INSERT INTO ledger_entries
         (organization_id, station_id, register_type, direction, account_name, counterparty_name, amount, gst_amount, payment_mode, reference_code, description, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING id, register_type AS "registerType", amount::float AS amount, entry_date AS "entryDate"`,
      [
        organizationId,
        dto.stationId ?? null,
        dto.registerType,
        dto.direction,
        dto.accountName.trim(),
        dto.counterpartyName?.trim() || null,
        dto.amount,
        dto.gstAmount ?? 0,
        dto.paymentMode,
        dto.referenceCode?.trim() || null,
        dto.description.trim(),
        user.id,
      ],
    );
    await this.audit.record(user, 'LEDGER_ENTRY_POSTED', 'ledger_entry', res.rows[0].id as string, { registerType: dto.registerType, amount: dto.amount });
    return res.rows[0];
  }

  async reverseLedgerEntry(id: string, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'ACCOUNTANT'], 'create ledger reversals');

    const origRes = await this.database.query<Record<string, unknown>>(
      'SELECT * FROM ledger_entries WHERE id = $1 AND organization_id = $2',
      [id, organizationId],
    );
    const orig = origRes.rows[0];
    if (!orig) throw new NotFoundException('Ledger entry not found.');
    if (orig.is_reversal) throw new BadRequestException('Cannot reverse an entry that is already a reversal.');

    const oppositeDir = orig.direction === 'INFLOW' ? 'OUTFLOW' : 'INFLOW';
    const res = await this.database.query(
      `INSERT INTO ledger_entries
         (organization_id, station_id, register_type, direction, account_name, counterparty_name, amount, gst_amount, payment_mode, reference_code, description, is_reversal, reversed_entry_id, approval_status, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, TRUE, $12, 'APPROVED', $13)
       RETURNING id, direction, amount::float AS amount`,
      [
        organizationId,
        orig.station_id ?? null,
        orig.register_type,
        oppositeDir,
        orig.account_name,
        orig.counterparty_name ?? null,
        orig.amount,
        orig.gst_amount,
        orig.payment_mode,
        `REV-${orig.reference_code ?? id.slice(0, 6)}`,
        `Reversal of: ${orig.description}`,
        id,
        user.id,
      ],
    );
    await this.audit.record(user, 'LEDGER_ENTRY_REVERSED', 'ledger_entry', res.rows[0].id as string, { reversedId: id });
    return res.rows[0];
  }

  async importBankStatement(dto: ImportStatementRowDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'ACCOUNTANT', 'MANAGER'], 'import bank/UPI statements');

    const dup = await this.database.query<{ id: string }>(
      'SELECT id FROM bank_upi_statements WHERE organization_id = $1 AND txn_ref = $2',
      [organizationId, dto.txnRef.trim()],
    );
    const matchLedger = await this.database.query<{ id: string }>(
      `SELECT id FROM ledger_entries WHERE organization_id = $1 AND amount = $2 AND is_reconciled = FALSE LIMIT 1`,
      [organizationId, dto.amount],
    );

    const status = dup.rowCount ? 'DUPLICATE_FLAGGED' : matchLedger.rowCount ? 'MATCHED' : 'UNMATCHED';
    const matchedId = matchLedger.rows[0]?.id ?? null;

    const res = await this.database.query(
      `INSERT INTO bank_upi_statements (organization_id, channel, txn_ref, amount, narration, match_status, matched_ledger_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, match_status AS "matchStatus"`,
      [organizationId, dto.channel, dto.txnRef.trim(), dto.amount, dto.narration?.trim() || null, status, matchedId],
    );
    if (matchedId && status === 'MATCHED') {
      await this.database.query('UPDATE ledger_entries SET is_reconciled = TRUE WHERE id = $1', [matchedId]);
    }
    return res.rows[0];
  }

  // --- 5. HR & WORKFORCE ---
  async getHrOverview(user: RequestUser, orgId?: string) {
    const { organizationId } = this.scope.resolveOrganizationContext(user, orgId);
    const [employees, attendance] = await Promise.all([
      this.database
        .query(
          `SELECT e.id, e.full_name AS "fullName", e.phone, e.role_title AS "roleTitle",
                  e.shift_preference AS "shiftPreference", e.monthly_salary::float AS "monthlySalary",
                  e.status, s.name AS "stationName"
           FROM employees e LEFT JOIN stations s ON s.id = e.station_id
           WHERE e.organization_id = $1 ORDER BY e.full_name`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query(
          `SELECT a.id, e.full_name AS "employeeName", a.attendance_date AS "attendanceDate",
                  a.status, a.overtime_hours::float AS "overtimeHours", a.advance_amount::float AS "advanceAmount", a.notes
           FROM employee_attendance a JOIN employees e ON e.id = a.employee_id
           WHERE a.organization_id = $1 ORDER BY a.attendance_date DESC, a.created_at DESC LIMIT 40`,
          [organizationId],
        )
        .then((r) => r.rows),
    ]);
    return { employees, attendance };
  }

  async createEmployee(dto: CreateEmployeeDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER'], 'manage employees');
    const res = await this.database.query(
      `INSERT INTO employees (organization_id, station_id, full_name, phone, role_title, shift_preference, monthly_salary)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, full_name AS "fullName", role_title AS "roleTitle"`,
      [organizationId, dto.stationId ?? null, dto.fullName.trim(), dto.phone?.trim() || null, dto.roleTitle.trim(), dto.shiftPreference ?? 'MORNING', dto.monthlySalary ?? 0],
    );
    await this.audit.record(user, 'EMPLOYEE_CREATED', 'employee', res.rows[0].id as string, { fullName: dto.fullName });

    if (dto.createLogin && dto.email) {
      const invited = await this.inviteStaffAccount(
        {
          fullName: dto.fullName.trim(),
          email: dto.email,
          role: dto.systemRole ?? 'ATTENDANT',
          stationId: dto.stationId,
        },
        user,
      );
      return { ...res.rows[0], invitation: invited.invitation };
    }
    return res.rows[0];
  }

  async listStaffAccounts(user: RequestUser, orgId?: string) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user, orgId);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER'], 'view staff portal accounts');
    const res = await this.database.query(
      `SELECT u.id, u.email, u.full_name AS "fullName", m.role, m.station_id AS "stationId",
              s.name AS "stationName", u.is_active AS "isActive",
              COALESCE(u.must_change_password, FALSE) AS "mustChangePassword",
              COALESCE(u.email_verified, FALSE) AS "emailVerified",
              u.last_login_at AS "lastLoginAt"
       FROM organization_memberships m
       JOIN users u ON u.id = m.user_id
       LEFT JOIN stations s ON s.id = m.station_id
       WHERE m.organization_id = $1 AND m.is_active = TRUE AND u.deleted_at IS NULL
       ORDER BY m.role ASC, u.full_name ASC`,
      [organizationId],
    );
    return res.rows;
  }

  async inviteStaffAccount(dto: InviteStaffAccountDto, user: RequestUser, orgId?: string) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user, orgId);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER'], 'invite staff portal accounts');
    if (role === 'MANAGER' && dto.role === 'MANAGER') {
      throw new ForbiddenException('Station Managers cannot invite another Manager account.');
    }

    const normalizedEmail = dto.email.trim().toLowerCase();
    const unexposedHash = await argon2.hash(randomBytes(32).toString('base64url'), { type: argon2.argon2id });

    let staffUserId: string;
    let existingFirebaseUid: string | null = null;
    try {
      const created = await this.database.transaction(async (client) => {
        if (dto.stationId) {
          const st = await client.query('SELECT id FROM stations WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL', [
            dto.stationId,
            organizationId,
          ]);
          if (!st.rowCount) throw new BadRequestException('Selected station does not belong to this organisation.');
        }

        const existingUser = await client.query<{ id: string; firebase_uid: string | null; platform_role: string | null }>(
          'SELECT id, firebase_uid, platform_role FROM users WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL',
          [normalizedEmail],
        );

        let userId: string;
        if (existingUser.rowCount) {
          if (existingUser.rows[0].platform_role) {
            throw new ConflictException('This email belongs to a platform governance account and cannot be added as station staff.');
          }
          userId = existingUser.rows[0].id;
          existingFirebaseUid = existingUser.rows[0].firebase_uid;
        } else {
          const inserted = await client.query<{ id: string }>(
            `INSERT INTO users (email, full_name, password_hash, must_change_password)
             VALUES ($1, $2, $3, TRUE) RETURNING id`,
            [normalizedEmail, dto.fullName.trim(), unexposedHash],
          );
          userId = inserted.rows[0].id;
        }

        const existingMembership = await client.query(
          'SELECT id FROM organization_memberships WHERE user_id = $1 AND organization_id = $2',
          [userId, organizationId],
        );
        if (existingMembership.rowCount) {
          throw new ConflictException('This user already has an active role inside your organisation.');
        }

        await client.query(
          `INSERT INTO organization_memberships (user_id, organization_id, station_id, role, is_active)
           VALUES ($1, $2, $3, $4, TRUE)`,
          [userId, organizationId, dto.stationId ?? null, dto.role],
        );
        return userId;
      });
      staffUserId = created;
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('A user with this email or membership already exists.');
      }
      throw error;
    }

    const invite = this.firebase
      ? await this.firebase.provisionPasswordSetupInvite({
          userId: staffUserId,
          email: normalizedEmail,
          fullName: dto.fullName.trim(),
          existingFirebaseUid,
        })
      : {
          firebaseUid: existingFirebaseUid,
          email: normalizedEmail,
          emailSent: false,
          delivery: 'not_sent' as const,
          detail: 'Email setup service is not configured.',
          setupLink: null,
        };

    if (invite.firebaseUid && !existingFirebaseUid) {
      await this.database
        .query('UPDATE users SET firebase_uid = COALESCE(firebase_uid, $2), updated_at = NOW() WHERE id = $1', [
          staffUserId,
          invite.firebaseUid,
        ])
        .catch(() => undefined);
    }

    await this.audit.record(user, 'STAFF_ACCOUNT_INVITED', 'user', staffUserId, {
      organizationId,
      role: dto.role,
      email: normalizedEmail,
      delivery: invite.delivery,
    });

    return {
      staff: {
        id: staffUserId,
        email: normalizedEmail,
        fullName: dto.fullName.trim(),
        role: dto.role,
        stationId: dto.stationId ?? null,
      },
      invitation: {
        email: invite.email,
        emailSent: invite.emailSent,
        delivery: invite.delivery,
        detail: invite.detail,
        setupLink: invite.setupLink,
        mustChangePassword: true,
      },
    };
  }

  async resendStaffInvite(staffUserId: string, user: RequestUser, orgId?: string) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user, orgId);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER'], 'resend staff password setup links');

    const res = await this.database.query<{
      id: string;
      email: string;
      full_name: string;
      firebase_uid: string | null;
      member_role: string;
    }>(
      `SELECT u.id, u.email, u.full_name, u.firebase_uid, m.role::text AS member_role
       FROM organization_memberships m
       JOIN users u ON u.id = m.user_id
       WHERE m.organization_id = $1 AND u.id = $2 AND m.is_active = TRUE AND u.deleted_at IS NULL`,
      [organizationId, staffUserId],
    );
    const target = res.rows[0];
    if (!target) throw new NotFoundException('Staff member not found inside this organisation.');
    if (target.member_role === 'OWNER' && role !== 'OWNER') {
      throw new ForbiddenException('Only an Owner can resend credentials for an Owner account.');
    }

    const invite = this.firebase
      ? await this.firebase.provisionPasswordSetupInvite({
          userId: target.id,
          email: target.email,
          fullName: target.full_name,
          existingFirebaseUid: target.firebase_uid,
        })
      : {
          firebaseUid: target.firebase_uid,
          email: target.email,
          emailSent: false,
          delivery: 'not_sent' as const,
          detail: 'Email setup service is not configured.',
          setupLink: null,
        };
    if (invite.firebaseUid && !target.firebase_uid) {
      await this.database
        .query('UPDATE users SET firebase_uid = COALESCE(firebase_uid, $2), updated_at = NOW() WHERE id = $1', [
          target.id,
          invite.firebaseUid,
        ])
        .catch(() => undefined);
    }

    await this.audit.record(user, 'STAFF_INVITE_RESENT', 'user', target.id, {
      organizationId,
      delivery: invite.delivery,
    });
    return {
      email: invite.email,
      emailSent: invite.emailSent,
      delivery: invite.delivery,
      detail: invite.detail,
      setupLink: invite.setupLink,
      mustChangePassword: true,
    };
  }

  async recordAttendance(dto: RecordAttendanceDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'SUPERVISOR'], 'record attendance');
    const res = await this.database.query(
      `INSERT INTO employee_attendance (organization_id, employee_id, status, overtime_hours, advance_amount, notes, recorded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, status, attendance_date AS "attendanceDate"`,
      [organizationId, dto.employeeId, dto.status, dto.overtimeHours ?? 0, dto.advanceAmount ?? 0, dto.notes?.trim() || null, user.id],
    );
    return res.rows[0];
  }

  // --- 6. FLEET & CREDIT ---
  async getFleetOverview(user: RequestUser, orgId?: string) {
    const { organizationId } = this.scope.resolveOrganizationContext(user, orgId);
    const [accounts, vehicles, slips] = await Promise.all([
      this.database
        .query(
          `SELECT id, company_name AS "companyName", contact_name AS "contactName", phone, gstin,
                  credit_limit::float AS "creditLimit", outstanding_balance::float AS "outstandingBalance", status
           FROM fleet_accounts WHERE organization_id = $1 ORDER BY company_name`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query(
          `SELECT v.id, v.fleet_account_id AS "fleetAccountId", f.company_name AS "companyName",
                  v.vehicle_number AS "vehicleNumber", v.driver_name AS "driverName",
                  v.fuel_preference AS "fuelPreference", v.status
           FROM fleet_vehicles v JOIN fleet_accounts f ON f.id = v.fleet_account_id
           WHERE f.organization_id = $1 ORDER BY f.company_name, v.vehicle_number`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query(
          `SELECT sl.id, sl.slip_number AS "slipNumber", f.company_name AS "companyName", v.vehicle_number AS "vehicleNumber",
                  sl.fuel_name AS "fuelName", sl.liters::float AS liters, sl.amount::float AS amount, sl.status, sl.created_at AS "createdAt"
           FROM fleet_credit_slips sl
           JOIN fleet_accounts f ON f.id = sl.fleet_account_id
           LEFT JOIN fleet_vehicles v ON v.id = sl.vehicle_id
           WHERE sl.organization_id = $1 ORDER BY sl.created_at DESC LIMIT 40`,
          [organizationId],
        )
        .then((r) => r.rows),
    ]);
    return { accounts, vehicles, slips };
  }

  async createFleetAccount(dto: CreateFleetAccountDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'ACCOUNTANT'], 'create fleet accounts');
    const res = await this.database.query(
      `INSERT INTO fleet_accounts (organization_id, company_name, contact_name, phone, gstin, credit_limit)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, company_name AS "companyName", credit_limit::float AS "creditLimit"`,
      [organizationId, dto.companyName.trim(), dto.contactName?.trim() || null, dto.phone?.trim() || null, dto.gstin?.trim() || null, dto.creditLimit ?? 50000],
    );
    return res.rows[0];
  }

  async createFleetVehicle(dto: CreateFleetVehicleDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'FLEET_CUSTOMER'], 'add fleet vehicles');
    const fleet = await this.database.query('SELECT id FROM fleet_accounts WHERE id = $1 AND organization_id = $2', [
      dto.fleetAccountId,
      organizationId,
    ]);
    if (!fleet.rowCount) throw new NotFoundException('Fleet account not found.');
    const res = await this.database.query(
      `INSERT INTO fleet_vehicles (fleet_account_id, vehicle_number, driver_name, fuel_preference)
       VALUES ($1, $2, $3, $4)
       RETURNING id, vehicle_number AS "vehicleNumber", driver_name AS "driverName"`,
      [dto.fleetAccountId, dto.vehicleNumber.trim().toUpperCase(), dto.driverName?.trim() || null, dto.fuelPreference ?? 'DIESEL'],
    );
    return res.rows[0];
  }

  async createFleetSlip(dto: CreateFleetSlipDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'SUPERVISOR', 'ATTENDANT', 'FLEET_CUSTOMER'], 'issue credit slips');
    await this.scope.verifyStationInOrg(this.database, organizationId, dto.stationId);

    const slipNumber = `SLP-${Date.now().toString(36).toUpperCase()}`;
    const res = await this.database.query(
      `INSERT INTO fleet_credit_slips (organization_id, station_id, fleet_account_id, vehicle_id, slip_number, fuel_name, liters, amount, issued_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, slip_number AS "slipNumber", amount::float AS amount, status`,
      [organizationId, dto.stationId, dto.fleetAccountId, dto.vehicleId ?? null, slipNumber, dto.fuelName.trim(), dto.liters, dto.amount, user.id],
    );
    await this.database.query(
      `INSERT INTO business_approvals (organization_id, station_id, approval_type, target_entity, target_id, title, amount, requested_by)
       VALUES ($1, $2, 'FLEET_CREDIT_SLIP', 'fleet_credit_slip', $3, $4, $5, $6)`,
      [organizationId, dto.stationId, res.rows[0].id, `Fleet Credit Slip ${slipNumber}`, dto.amount, user.id],
    );
    return res.rows[0];
  }

  // --- 7. CRM & LOYALTY ---
  async getCrmOverview(user: RequestUser, orgId?: string) {
    const { organizationId } = this.scope.resolveOrganizationContext(user, orgId);
    const [customers, engagements] = await Promise.all([
      this.database
        .query(
          `SELECT id, full_name AS "fullName", phone, email, segment, loyalty_points AS "loyaltyPoints",
                  wallet_balance::float AS "walletBalance", total_spend::float AS "totalSpend"
           FROM crm_customers WHERE organization_id = $1 ORDER BY total_spend DESC, full_name`,
          [organizationId],
        )
        .then((r) => r.rows),
      this.database
        .query(
          `SELECT e.id, c.full_name AS "customerName", e.kind, e.title, e.detail, e.points_delta AS "pointsDelta", e.status, e.created_at AS "createdAt"
           FROM crm_engagements e LEFT JOIN crm_customers c ON c.id = e.customer_id
           WHERE e.organization_id = $1 ORDER BY e.created_at DESC LIMIT 30`,
          [organizationId],
        )
        .then((r) => r.rows),
    ]);
    return { customers, engagements };
  }

  async createCrmCustomer(dto: CreateCrmCustomerDto, user: RequestUser) {
    const { organizationId } = this.scope.resolveOrganizationContext(user);
    const res = await this.database.query(
      `INSERT INTO crm_customers (organization_id, full_name, phone, email, segment)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, full_name AS "fullName", segment, loyalty_points AS "loyaltyPoints"`,
      [organizationId, dto.fullName.trim(), dto.phone?.trim() || null, dto.email?.trim() || null, dto.segment ?? 'REGULAR'],
    );
    return res.rows[0];
  }

  async createCrmEngagement(dto: CreateCrmEngagementDto, user: RequestUser) {
    const { organizationId } = this.scope.resolveOrganizationContext(user);
    const res = await this.database.query(
      `INSERT INTO crm_engagements (organization_id, customer_id, kind, title, detail, points_delta)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, kind, title, created_at AS "createdAt"`,
      [organizationId, dto.customerId ?? null, dto.kind, dto.title.trim(), dto.detail?.trim() || null, dto.pointsDelta ?? 0],
    );
    if (dto.customerId && dto.pointsDelta) {
      await this.database.query('UPDATE crm_customers SET loyalty_points = GREATEST(0, loyalty_points + $2) WHERE id = $1', [
        dto.customerId,
        dto.pointsDelta,
      ]);
    }
    return res.rows[0];
  }

  // --- 8. PROCUREMENT, 9. STORE, 10. MAINTENANCE ---
  async getProcurementOverview(user: RequestUser, orgId?: string) {
    const { organizationId } = this.scope.resolveOrganizationContext(user, orgId);
    const [suppliers, orders] = await Promise.all([
      this.database
        .query(`SELECT id, name, category, gstin, phone, rating::float AS rating, status FROM suppliers WHERE organization_id = $1 ORDER BY name`, [
          organizationId,
        ])
        .then((r) => r.rows),
      this.database
        .query(
          `SELECT po.id, po.po_number AS "poNumber", sp.name AS "supplierName", po.item_summary AS "itemSummary",
                  po.quoted_amount::float AS "quotedAmount", po.status, po.created_at AS "createdAt"
           FROM purchase_orders po JOIN suppliers sp ON sp.id = po.supplier_id
           WHERE po.organization_id = $1 ORDER BY po.created_at DESC LIMIT 30`,
          [organizationId],
        )
        .then((r) => r.rows),
    ]);
    return { suppliers, orders };
  }

  async createSupplier(dto: CreateSupplierDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'ACCOUNTANT'], 'create suppliers');
    const res = await this.database.query(
      `INSERT INTO suppliers (organization_id, name, category, gstin, phone)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, name, category`,
      [organizationId, dto.name.trim(), dto.category?.trim() || 'FUEL_OMC', dto.gstin?.trim() || null, dto.phone?.trim() || null],
    );
    return res.rows[0];
  }

  async createPurchaseOrder(dto: CreatePurchaseOrderDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'ACCOUNTANT'], 'create purchase orders');
    const poNumber = `PO-${Date.now().toString(36).toUpperCase()}`;
    const res = await this.database.query(
      `INSERT INTO purchase_orders (organization_id, station_id, supplier_id, po_number, item_summary, quoted_amount, quotation_notes, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, po_number AS "poNumber", quoted_amount::float AS "quotedAmount", status`,
      [organizationId, dto.stationId ?? null, dto.supplierId, poNumber, dto.itemSummary.trim(), dto.quotedAmount, dto.quotationNotes?.trim() || null, user.id],
    );
    await this.database.query(
      `INSERT INTO business_approvals (organization_id, station_id, approval_type, target_entity, target_id, title, amount, requested_by)
       VALUES ($1, $2, 'PURCHASE_ORDER', 'purchase_order', $3, $4, $5, $6)`,
      [organizationId, dto.stationId ?? null, res.rows[0].id, `Purchase Order ${poNumber}`, dto.quotedAmount, user.id],
    );
    return res.rows[0];
  }

  async getStoreOverview(user: RequestUser, orgId?: string) {
    const { organizationId } = this.scope.resolveOrganizationContext(user, orgId);
    return this.database
      .query(
        `SELECT p.id, s.name AS "stationName", p.sku_code AS "skuCode", p.barcode, p.name, p.category,
                p.cost_price::float AS "costPrice", p.unit_price::float AS "unitPrice",
                p.stock_qty AS "stockQty", p.reorder_level AS "reorderLevel", p.expiry_date AS "expiryDate"
         FROM store_products p JOIN stations s ON s.id = p.station_id
         WHERE p.organization_id = $1 ORDER BY p.name`,
        [organizationId],
      )
      .then((r) => r.rows);
  }

  async createStoreProduct(dto: CreateStoreProductDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'SUPERVISOR'], 'manage store inventory');
    await this.scope.verifyStationInOrg(this.database, organizationId, dto.stationId);
    const res = await this.database.query(
      `INSERT INTO store_products (organization_id, station_id, sku_code, barcode, name, category, cost_price, unit_price, stock_qty, expiry_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, sku_code AS "skuCode", name, stock_qty AS "stockQty"`,
      [
        organizationId,
        dto.stationId,
        dto.skuCode.trim().toUpperCase(),
        dto.barcode?.trim() || null,
        dto.name.trim(),
        dto.category?.trim() || 'LUBRICANT',
        dto.costPrice,
        dto.unitPrice,
        dto.stockQty,
        dto.expiryDate || null,
      ],
    );
    return res.rows[0];
  }

  async getMaintenanceOverview(user: RequestUser, orgId?: string) {
    const { organizationId } = this.scope.resolveOrganizationContext(user, orgId);
    return this.database
      .query(
        `SELECT m.id, s.name AS "stationName", m.equipment_name AS "equipmentName", m.record_type AS "recordType",
                m.due_date AS "dueDate", m.expiry_date AS "expiryDate", m.cost_amount::float AS "costAmount",
                m.status, m.notes, m.created_at AS "createdAt"
         FROM maintenance_records m JOIN stations s ON s.id = m.station_id
         WHERE m.organization_id = $1 ORDER BY m.created_at DESC LIMIT 40`,
        [organizationId],
      )
      .then((r) => r.rows);
  }

  async createMaintenanceRecord(dto: CreateMaintenanceRecordDto, user: RequestUser) {
    const { organizationId, role } = this.scope.resolveOrganizationContext(user);
    this.scope.requireOrgRoles(role, ['OWNER', 'MANAGER', 'SUPERVISOR'], 'record maintenance or safety logs');
    await this.scope.verifyStationInOrg(this.database, organizationId, dto.stationId);
    const res = await this.database.query(
      `INSERT INTO maintenance_records (organization_id, station_id, equipment_name, record_type, due_date, expiry_date, cost_amount, notes, recorded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, equipment_name AS "equipmentName", record_type AS "recordType", status`,
      [
        organizationId,
        dto.stationId,
        dto.equipmentName.trim(),
        dto.recordType,
        dto.dueDate || null,
        dto.expiryDate || null,
        dto.costAmount ?? 0,
        dto.notes?.trim() || null,
        user.id,
      ],
    );
    return res.rows[0];
  }
}
