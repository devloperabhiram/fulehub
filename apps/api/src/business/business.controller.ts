import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RequestUser } from '../common/types';
import {
  AskBusinessCopilotDto,
  CreateBusinessDocumentDto,
  CreateBusinessWorkflowDto,
  CreateCrmCustomerDto,
  CreateCrmEngagementDto,
  CreateEmployeeDto,
  CreateFleetAccountDto,
  CreateFleetSlipDto,
  CreateFleetVehicleDto,
  CreateFuelProductDto,
  CreateLedgerEntryDto,
  CreateMaintenanceRecordDto,
  CreateMarketplaceEnquiryDto,
  CreateNozzleDto,
  CreatePurchaseOrderDto,
  CreateStoreProductDto,
  CreateSupplierDto,
  CreateTankDto,
  CsvImportDto,
  DecideApprovalDto,
  ImportStatementRowDto,
  InviteStaffAccountDto,
  OpenShiftDto,
  RecordAttendanceDto,
  RecordNozzleReadingDto,
  RecordTankDipDto,
  RecordTankerDeliveryDto,
  RunSimulationDto,
  SettleShiftDto,
  UpdateExceptionDto,
  UpdateFuelPriceDto,
} from './business.dto';
import { BusinessIntelligenceService } from './business-intelligence.service';
import { BusinessOperationsService } from './business-operations.service';

@Controller('business')
@UseGuards(JwtAuthGuard)
export class BusinessController {
  constructor(
    @Inject(BusinessOperationsService) private readonly ops: BusinessOperationsService,
    @Inject(BusinessIntelligenceService) private readonly intel: BusinessIntelligenceService,
  ) {}

  @Get('command-centre')
  commandCentre(@CurrentUser() user: RequestUser, @Query('orgId') orgId?: string) {
    return this.intel.getCommandCentreAndBrief(user, orgId);
  }

  @Get('stations')
  stations(@CurrentUser() user: RequestUser, @Query('orgId') orgId?: string) {
    return this.ops.getStationsForUser(user, orgId);
  }

  @Get('fuel')
  fuel(@CurrentUser() user: RequestUser, @Query('orgId') orgId?: string) {
    return this.ops.getFuelOverview(user, orgId);
  }

  @Post('fuel/products')
  createFuelProduct(@Body() dto: CreateFuelProductDto, @CurrentUser() user: RequestUser) {
    return this.ops.createFuelProduct(dto, user);
  }

  @Patch('fuel/products/:id/price')
  updateFuelPrice(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFuelPriceDto, @CurrentUser() user: RequestUser) {
    return this.ops.updateFuelPrice(id, dto, user);
  }

  @Post('fuel/nozzles')
  createNozzle(@Body() dto: CreateNozzleDto, @CurrentUser() user: RequestUser) {
    return this.ops.createNozzle(dto, user);
  }

  @Post('fuel/readings')
  recordNozzleReading(@Body() dto: RecordNozzleReadingDto, @CurrentUser() user: RequestUser) {
    return this.ops.recordNozzleReading(dto, user);
  }

  @Get('tanks')
  tanks(@CurrentUser() user: RequestUser, @Query('orgId') orgId?: string) {
    return this.ops.getTanksOverview(user, orgId);
  }

  @Post('tanks')
  createTank(@Body() dto: CreateTankDto, @CurrentUser() user: RequestUser) {
    return this.ops.createTank(dto, user);
  }

  @Post('tanks/dips')
  recordTankDip(@Body() dto: RecordTankDipDto, @CurrentUser() user: RequestUser) {
    return this.ops.recordTankDip(dto, user);
  }

  @Post('tanks/deliveries')
  recordTankerDelivery(@Body() dto: RecordTankerDeliveryDto, @CurrentUser() user: RequestUser) {
    return this.ops.recordTankerDelivery(dto, user);
  }

  @Get('shifts')
  shifts(@CurrentUser() user: RequestUser, @Query('orgId') orgId?: string) {
    return this.ops.listShifts(user, orgId);
  }

  @Post('shifts')
  openShift(@Body() dto: OpenShiftDto, @CurrentUser() user: RequestUser) {
    return this.ops.openShift(dto, user);
  }

  @Post('shifts/:id/settle')
  settleShift(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SettleShiftDto, @CurrentUser() user: RequestUser) {
    return this.ops.settleShift(id, dto, user);
  }

  @Get('finance')
  finance(@CurrentUser() user: RequestUser, @Query('orgId') orgId?: string) {
    return this.ops.getFinanceOverview(user, orgId);
  }

  @Post('finance/entries')
  createLedgerEntry(@Body() dto: CreateLedgerEntryDto, @CurrentUser() user: RequestUser) {
    return this.ops.createLedgerEntry(dto, user);
  }

  @Post('finance/entries/:id/reverse')
  reverseLedgerEntry(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestUser) {
    return this.ops.reverseLedgerEntry(id, user);
  }

  @Post('finance/statements')
  importBankStatement(@Body() dto: ImportStatementRowDto, @CurrentUser() user: RequestUser) {
    return this.ops.importBankStatement(dto, user);
  }

  @Get('hr')
  hr(@CurrentUser() user: RequestUser, @Query('orgId') orgId?: string) {
    return this.ops.getHrOverview(user, orgId);
  }

  @Post('hr/employees')
  createEmployee(@Body() dto: CreateEmployeeDto, @CurrentUser() user: RequestUser) {
    return this.ops.createEmployee(dto, user);
  }

  @Post('hr/attendance')
  recordAttendance(@Body() dto: RecordAttendanceDto, @CurrentUser() user: RequestUser) {
    return this.ops.recordAttendance(dto, user);
  }

  @Get('hr/staff-accounts')
  staffAccounts(@CurrentUser() user: RequestUser, @Query('orgId') orgId?: string) {
    return this.ops.listStaffAccounts(user, orgId);
  }

  @Post('hr/staff-accounts')
  inviteStaffAccount(@Body() dto: InviteStaffAccountDto, @CurrentUser() user: RequestUser, @Query('orgId') orgId?: string) {
    return this.ops.inviteStaffAccount(dto, user, orgId);
  }

  @Post('hr/staff-accounts/:userId/resend-invite')
  resendStaffInvite(
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: RequestUser,
    @Query('orgId') orgId?: string,
  ) {
    return this.ops.resendStaffInvite(userId, user, orgId);
  }

  @Get('fleet')
  fleet(@CurrentUser() user: RequestUser, @Query('orgId') orgId?: string) {
    return this.ops.getFleetOverview(user, orgId);
  }

  @Post('fleet/accounts')
  createFleetAccount(@Body() dto: CreateFleetAccountDto, @CurrentUser() user: RequestUser) {
    return this.ops.createFleetAccount(dto, user);
  }

  @Post('fleet/vehicles')
  createFleetVehicle(@Body() dto: CreateFleetVehicleDto, @CurrentUser() user: RequestUser) {
    return this.ops.createFleetVehicle(dto, user);
  }

  @Post('fleet/slips')
  createFleetSlip(@Body() dto: CreateFleetSlipDto, @CurrentUser() user: RequestUser) {
    return this.ops.createFleetSlip(dto, user);
  }

  @Get('crm')
  crm(@CurrentUser() user: RequestUser, @Query('orgId') orgId?: string) {
    return this.ops.getCrmOverview(user, orgId);
  }

  @Post('crm/customers')
  createCrmCustomer(@Body() dto: CreateCrmCustomerDto, @CurrentUser() user: RequestUser) {
    return this.ops.createCrmCustomer(dto, user);
  }

  @Post('crm/engagements')
  createCrmEngagement(@Body() dto: CreateCrmEngagementDto, @CurrentUser() user: RequestUser) {
    return this.ops.createCrmEngagement(dto, user);
  }

  @Get('procurement')
  procurement(@CurrentUser() user: RequestUser, @Query('orgId') orgId?: string) {
    return this.ops.getProcurementOverview(user, orgId);
  }

  @Post('procurement/suppliers')
  createSupplier(@Body() dto: CreateSupplierDto, @CurrentUser() user: RequestUser) {
    return this.ops.createSupplier(dto, user);
  }

  @Post('procurement/orders')
  createPurchaseOrder(@Body() dto: CreatePurchaseOrderDto, @CurrentUser() user: RequestUser) {
    return this.ops.createPurchaseOrder(dto, user);
  }

  @Get('store')
  store(@CurrentUser() user: RequestUser, @Query('orgId') orgId?: string) {
    return this.ops.getStoreOverview(user, orgId);
  }

  @Post('store/products')
  createStoreProduct(@Body() dto: CreateStoreProductDto, @CurrentUser() user: RequestUser) {
    return this.ops.createStoreProduct(dto, user);
  }

  @Get('maintenance')
  maintenance(@CurrentUser() user: RequestUser, @Query('orgId') orgId?: string) {
    return this.ops.getMaintenanceOverview(user, orgId);
  }

  @Post('maintenance')
  createMaintenanceRecord(@Body() dto: CreateMaintenanceRecordDto, @CurrentUser() user: RequestUser) {
    return this.ops.createMaintenanceRecord(dto, user);
  }

  @Get('intelligence')
  intelligence(@CurrentUser() user: RequestUser, @Query('orgId') orgId?: string) {
    return this.intel.getAllIntelligence(user, orgId);
  }

  @Get('copilot')
  copilotLogs(@CurrentUser() user: RequestUser) {
    return this.intel.listCopilotLogs(user);
  }

  @Post('copilot/ask')
  askCopilot(@Body() dto: AskBusinessCopilotDto, @CurrentUser() user: RequestUser) {
    return this.intel.askBusinessCopilot(dto, user);
  }

  @Post('simulate')
  simulate(@Body() dto: RunSimulationDto, @CurrentUser() user: RequestUser) {
    return this.intel.runWhatIfSimulation(dto, user);
  }

  @Get('exceptions')
  exceptions(@CurrentUser() user: RequestUser) {
    return this.intel.listExceptions(user);
  }

  @Patch('exceptions/:id')
  updateException(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateExceptionDto, @CurrentUser() user: RequestUser) {
    return this.intel.updateException(id, dto, user);
  }

  @Get('approvals')
  approvals(@CurrentUser() user: RequestUser) {
    return this.intel.listApprovals(user);
  }

  @Post('approvals/:id/decide')
  decideApproval(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DecideApprovalDto, @CurrentUser() user: RequestUser) {
    return this.intel.decideApproval(id, dto, user);
  }

  @Get('workflows')
  workflows(@CurrentUser() user: RequestUser) {
    return this.intel.listWorkflows(user);
  }

  @Post('workflows')
  createWorkflow(@Body() dto: CreateBusinessWorkflowDto, @CurrentUser() user: RequestUser) {
    return this.intel.createWorkflow(dto, user);
  }

  @Post('workflows/:id/run')
  runWorkflow(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestUser) {
    return this.intel.runWorkflow(id, user);
  }

  @Get('documents')
  documents(@CurrentUser() user: RequestUser) {
    return this.intel.listDocuments(user);
  }

  @Post('documents')
  createDocument(@Body() dto: CreateBusinessDocumentDto, @CurrentUser() user: RequestUser) {
    return this.intel.createDocument(dto, user);
  }

  @Post('documents/:id/verify')
  verifyDocument(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestUser) {
    return this.intel.verifyDocument(id, user);
  }

  @Post('import/csv')
  importCsv(@Body() dto: CsvImportDto, @CurrentUser() user: RequestUser) {
    return this.intel.importCsvData(dto, user);
  }

  @Get('marketplace')
  marketplace(@CurrentUser() user: RequestUser) {
    return this.intel.listMarketplace(user);
  }

  @Post('marketplace/enquiries')
  createMarketplaceEnquiry(@Body() dto: CreateMarketplaceEnquiryDto, @CurrentUser() user: RequestUser) {
    return this.intel.createMarketplaceEnquiry(dto, user);
  }

  @Get('search')
  search(@Query('q') q: string, @CurrentUser() user: RequestUser) {
    return this.intel.unifiedSearch(q ?? '', user);
  }
}
