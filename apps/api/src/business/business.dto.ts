import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';

export class CreateFuelProductDto {
  @IsUUID()
  stationId!: string;

  @IsString()
  @Length(2, 24)
  code!: string;

  @IsString()
  @Length(2, 80)
  name!: string;

  @IsIn(['PETROL', 'DIESEL', 'PREMIUM_PETROL', 'CNG', 'EV_CHARGE', 'OTHER'])
  category!: 'PETROL' | 'DIESEL' | 'PREMIUM_PETROL' | 'CNG' | 'EV_CHARGE' | 'OTHER';

  @IsNumber()
  @Min(0)
  currentPrice!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  gstRatePct?: number;
}

export class UpdateFuelPriceDto {
  @IsNumber()
  @Min(0)
  newPrice!: number;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class CreateNozzleDto {
  @IsUUID()
  stationId!: string;

  @IsUUID()
  fuelProductId!: string;

  @IsString()
  @Length(1, 30)
  dispenserCode!: string;

  @IsString()
  @Length(1, 30)
  nozzleCode!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  initialTotalizer?: number;
}

export class RecordNozzleReadingDto {
  @IsUUID()
  nozzleId!: string;

  @IsOptional()
  @IsUUID()
  shiftId?: string;

  @IsNumber()
  @Min(0)
  openingReading!: number;

  @IsNumber()
  @Min(0)
  closingReading!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  testLiters?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  selfUseLiters?: number;

  @IsOptional()
  @IsIn(['MANUAL', 'CSV_IMPORT', 'OFFLINE_SYNC'])
  entrySource?: 'MANUAL' | 'CSV_IMPORT' | 'OFFLINE_SYNC';

  @IsOptional()
  @IsString()
  clientIdempotencyKey?: string;
}

export class CreateTankDto {
  @IsUUID()
  stationId!: string;

  @IsUUID()
  fuelProductId!: string;

  @IsString()
  @Length(2, 30)
  tankCode!: string;

  @IsString()
  @Length(2, 80)
  name!: string;

  @IsNumber()
  @Min(100)
  capacityLiters!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  openingStockLiters?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  reorderLevelLiters?: number;

  @IsOptional()
  @IsString()
  calibrationChartNotes?: string;
}

export class RecordTankDipDto {
  @IsUUID()
  tankId!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  dipMm?: number;

  @IsNumber()
  @Min(0)
  physicalLiters!: number;

  @IsOptional()
  @IsNumber()
  densityKgM3?: number;

  @IsOptional()
  @IsNumber()
  temperatureC?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class RecordTankerDeliveryDto {
  @IsUUID()
  tankId!: string;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsString()
  @Length(2, 60)
  invoiceNumber!: string;

  @IsOptional()
  @IsString()
  vehicleNumber?: string;

  @IsNumber()
  @Min(1)
  quantityLiters!: number;

  @IsOptional()
  @IsNumber()
  densityKgM3?: number;

  @IsOptional()
  @IsNumber()
  temperatureC?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  invoiceAmount?: number;
}

export class OpenShiftDto {
  @IsUUID()
  stationId!: string;

  @IsIn(['MORNING', 'AFTERNOON', 'NIGHT', 'GENERAL'])
  shiftName!: 'MORNING' | 'AFTERNOON' | 'NIGHT' | 'GENERAL';

  @IsOptional()
  @IsString()
  handoverNotes?: string;
}

export class SettleShiftDto {
  @IsNumber()
  @Min(0)
  cashCollected!: number;

  @IsNumber()
  @Min(0)
  upiCollected!: number;

  @IsNumber()
  @Min(0)
  cardCollected!: number;

  @IsNumber()
  @Min(0)
  creditCollected!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  expenseTotal?: number;

  @IsOptional()
  @IsString()
  handoverNotes?: string;

  @IsOptional()
  @IsIn(['SUBMITTED', 'VERIFIED', 'APPROVED'])
  nextStatus?: 'SUBMITTED' | 'VERIFIED' | 'APPROVED';
}

export class CreateLedgerEntryDto {
  @IsOptional()
  @IsUUID()
  stationId?: string;

  @IsIn(['CASH_BOOK', 'BANK_BOOK', 'SALES', 'PURCHASE', 'EXPENSE', 'CREDIT_LEDGER', 'GST'])
  registerType!: 'CASH_BOOK' | 'BANK_BOOK' | 'SALES' | 'PURCHASE' | 'EXPENSE' | 'CREDIT_LEDGER' | 'GST';

  @IsIn(['INFLOW', 'OUTFLOW'])
  direction!: 'INFLOW' | 'OUTFLOW';

  @IsString()
  @Length(2, 100)
  accountName!: string;

  @IsOptional()
  @IsString()
  counterpartyName?: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gstAmount?: number;

  @IsIn(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'CREDIT'])
  paymentMode!: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER' | 'CREDIT';

  @IsOptional()
  @IsString()
  referenceCode?: string;

  @IsString()
  @Length(3, 300)
  description!: string;
}

export class ImportStatementRowDto {
  @IsIn(['BANK', 'UPI', 'CARD'])
  channel!: 'BANK' | 'UPI' | 'CARD';

  @IsString()
  txnRef!: string;

  @IsNumber()
  amount!: number;

  @IsOptional()
  @IsString()
  narration?: string;
}

export class CreateEmployeeDto {
  @IsOptional()
  @IsUUID()
  stationId?: string;

  @IsString()
  @Length(2, 120)
  fullName!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsString()
  @Length(2, 80)
  roleTitle!: string;

  @IsOptional()
  @IsString()
  shiftPreference?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlySalary?: number;

  @IsOptional()
  @IsBoolean()
  createLogin?: boolean;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsIn(['MANAGER', 'ACCOUNTANT', 'SUPERVISOR', 'ATTENDANT'])
  systemRole?: 'MANAGER' | 'ACCOUNTANT' | 'SUPERVISOR' | 'ATTENDANT';
}

export class InviteStaffAccountDto {
  @IsString()
  @Length(2, 120)
  fullName!: string;

  @IsEmail()
  email!: string;

  @IsIn(['MANAGER', 'ACCOUNTANT', 'SUPERVISOR', 'ATTENDANT', 'FLEET_CUSTOMER', 'CUSTOMER'])
  role!: 'MANAGER' | 'ACCOUNTANT' | 'SUPERVISOR' | 'ATTENDANT' | 'FLEET_CUSTOMER' | 'CUSTOMER';

  @IsOptional()
  @IsUUID()
  stationId?: string;
}

export class RecordAttendanceDto {
  @IsUUID()
  employeeId!: string;

  @IsIn(['PRESENT', 'ABSENT', 'LEAVE', 'HALF_DAY'])
  status!: 'PRESENT' | 'ABSENT' | 'LEAVE' | 'HALF_DAY';

  @IsOptional()
  @IsNumber()
  @Min(0)
  overtimeHours?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  advanceAmount?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateFleetAccountDto {
  @IsString()
  @Length(2, 140)
  companyName!: string;

  @IsOptional()
  @IsString()
  contactName?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  creditLimit?: number;
}

export class CreateFleetVehicleDto {
  @IsUUID()
  fleetAccountId!: string;

  @IsString()
  @Length(4, 30)
  vehicleNumber!: string;

  @IsOptional()
  @IsString()
  driverName?: string;

  @IsOptional()
  @IsString()
  fuelPreference?: string;
}

export class CreateFleetSlipDto {
  @IsUUID()
  stationId!: string;

  @IsUUID()
  fleetAccountId!: string;

  @IsOptional()
  @IsUUID()
  vehicleId?: string;

  @IsString()
  fuelName!: string;

  @IsNumber()
  @Min(0.5)
  liters!: number;

  @IsNumber()
  @Min(1)
  amount!: number;
}

export class CreateCrmCustomerDto {
  @IsString()
  @Length(2, 120)
  fullName!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsIn(['REGULAR', 'PREMIUM', 'CORPORATE', 'AT_RISK'])
  segment?: 'REGULAR' | 'PREMIUM' | 'CORPORATE' | 'AT_RISK';
}

export class CreateCrmEngagementDto {
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsIn(['RECEIPT', 'OFFER', 'COUPON', 'FEEDBACK', 'COMPLAINT'])
  kind!: 'RECEIPT' | 'OFFER' | 'COUPON' | 'FEEDBACK' | 'COMPLAINT';

  @IsString()
  @Length(2, 140)
  title!: string;

  @IsOptional()
  @IsString()
  detail?: string;

  @IsOptional()
  @IsInt()
  pointsDelta?: number;
}

export class CreateSupplierDto {
  @IsString()
  @Length(2, 140)
  name!: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsString()
  phone?: string;
}

export class CreatePurchaseOrderDto {
  @IsOptional()
  @IsUUID()
  stationId?: string;

  @IsUUID()
  supplierId!: string;

  @IsString()
  @Length(3, 240)
  itemSummary!: string;

  @IsNumber()
  @Min(0)
  quotedAmount!: number;

  @IsOptional()
  @IsString()
  quotationNotes?: string;
}

export class CreateStoreProductDto {
  @IsUUID()
  stationId!: string;

  @IsString()
  @Length(2, 40)
  skuCode!: string;

  @IsOptional()
  @IsString()
  barcode?: string;

  @IsString()
  @Length(2, 120)
  name!: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsNumber()
  @Min(0)
  costPrice!: number;

  @IsNumber()
  @Min(0)
  unitPrice!: number;

  @IsInt()
  @Min(0)
  stockQty!: number;

  @IsOptional()
  @IsString()
  expiryDate?: string;
}

export class CreateMaintenanceRecordDto {
  @IsUUID()
  stationId!: string;

  @IsString()
  @Length(2, 120)
  equipmentName!: string;

  @IsIn(['SCHEDULE', 'SERVICE', 'REPAIR', 'SAFETY_CHECKLIST', 'INCIDENT', 'LICENCE'])
  recordType!: 'SCHEDULE' | 'SERVICE' | 'REPAIR' | 'SAFETY_CHECKLIST' | 'INCIDENT' | 'LICENCE';

  @IsOptional()
  @IsString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  expiryDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  costAmount?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateExceptionDto {
  @IsIn(['OPEN', 'UNDER_REVIEW', 'AWAITING_APPROVAL', 'RESOLVED', 'CLOSED'])
  status!: 'OPEN' | 'UNDER_REVIEW' | 'AWAITING_APPROVAL' | 'RESOLVED' | 'CLOSED';

  @IsOptional()
  @IsString()
  resolutionNotes?: string;
}

export class DecideApprovalDto {
  @IsIn(['APPROVED', 'REJECTED'])
  status!: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  decisionNotes?: string;
}

export class AskBusinessCopilotDto {
  @IsString()
  @Length(2, 1000)
  question!: string;

  @IsOptional()
  @IsIn(['en', 'hi', 'or'])
  language?: 'en' | 'hi' | 'or';
}

export class RunSimulationDto {
  @IsNumber()
  @Min(-50)
  @Max(200)
  salesGrowthPct!: number;

  @IsNumber()
  @Min(-50)
  @Max(200)
  expenseChangePct!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  additionalStations?: number;

  @IsOptional()
  @IsNumber()
  @Min(-50)
  @Max(200)
  creditLimitChangePct?: number;
}

export class CreateBusinessWorkflowDto {
  @IsString()
  @Length(2, 120)
  name!: string;

  @IsString()
  @Length(3, 300)
  description!: string;

  @IsString()
  triggerType!: string;

  @IsArray()
  blocks!: Array<{ id: string; type: string; label: string }>;
}

export class CreateBusinessDocumentDto {
  @IsOptional()
  @IsUUID()
  stationId?: string;

  @IsString()
  @Length(2, 140)
  title!: string;

  @IsIn(['INVOICE', 'LICENCE', 'BANK_STATEMENT', 'CALIBRATION', 'EVIDENCE', 'REPORT'])
  category!: 'INVOICE' | 'LICENCE' | 'BANK_STATEMENT' | 'CALIBRATION' | 'EVIDENCE' | 'REPORT';

  @IsString()
  fileName!: string;

  @IsOptional()
  @IsObject()
  extractedFields?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  expiryDate?: string;
}

export class CreateMarketplaceEnquiryDto {
  @IsUUID()
  listingId!: string;

  @IsString()
  @Length(3, 140)
  subject!: string;

  @IsString()
  @Length(5, 500)
  details!: string;
}

export class CsvImportDto {
  @IsIn(['NOZZLE_READINGS', 'BANK_STATEMENTS', 'TANK_DIPS'])
  target!: 'NOZZLE_READINGS' | 'BANK_STATEMENTS' | 'TANK_DIPS';

  @IsOptional()
  @IsUUID()
  stationId?: string;

  @IsString()
  @Length(5, 50000)
  csvText!: string;
}
