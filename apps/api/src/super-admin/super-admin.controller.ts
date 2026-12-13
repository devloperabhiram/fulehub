import { Body, Controller, Get, Inject, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { GlobalRoles } from '../common/global-roles.decorator';
import { GlobalRolesGuard } from '../common/global-roles.guard';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RequestUser } from '../common/types';
import {
  AddTicketMessageDto,
  AssignSubscriptionDto,
  CreateAnnouncementDto,
  CreateHelpArticleDto,
  CreateOnboardingDto,
  CreatePlanDto,
  CreateRecoveryRequestDto,
  CreateRefundRequestDto,
  CreateTicketDto,
  RecordPaymentDto,
  ResolveRefundDto,
  ReviewOnboardingDto,
  ReviewRecoveryRequestDto,
  SendNotificationDto,
  SetOrgModuleDto,
  UpdateFeatureFlagDto,
  UpdateIntegrationDto,
  UpdateModuleDto,
  UpdatePlatformSettingDto,
  UpdateSubscriptionDto,
  UpdateTicketDto,
  UpsertCmsPageDto,
} from './super-admin.dto';
import { SuperAdminOpsService } from './super-admin-ops.service';
import { SuperAdminService } from './super-admin.service';

@Controller('super-admin')
@UseGuards(JwtAuthGuard, GlobalRolesGuard)
@GlobalRoles('SUPER_ADMIN')
export class SuperAdminController {
  constructor(
    @Inject(SuperAdminService) private readonly service: SuperAdminService,
    @Inject(SuperAdminOpsService) private readonly ops: SuperAdminOpsService,
  ) {}

  @Get('overview')
  overview() {
    return this.service.overview();
  }

  @Get('stations')
  stations(@Query('status') status?: string) {
    return this.service.listStations(status);
  }

  @Patch('stations/:id')
  updateStation(@Param('id') id: string, @Body() body: Record<string, unknown>, @CurrentUser() user: RequestUser) {
    return this.service.updateStation(id, body, user);
  }

  @Get('users')
  users(@Query('role') role?: string, @Query('search') search?: string) {
    return this.service.listUsers(role, search);
  }

  @Patch('users/:id/status')
  updateUserStatus(@Param('id') id: string, @Body() body: { isActive: boolean }, @CurrentUser() user: RequestUser) {
    return this.service.updateUserStatus(id, Boolean(body.isActive), user);
  }

  @Post('users/:id/reset-password')
  resetUserPassword(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.service.resetUserPassword(id, user);
  }

  @Get('subscriptions')
  subscriptions() {
    return this.service.getSubscriptionsOverview();
  }

  @Post('plans')
  createPlan(@Body() dto: CreatePlanDto, @CurrentUser() user: RequestUser) {
    return this.service.createPlan(dto, user);
  }

  @Post('subscriptions')
  assignSubscription(@Body() dto: AssignSubscriptionDto, @CurrentUser() user: RequestUser) {
    return this.service.assignSubscription(dto, user);
  }

  @Patch('subscriptions/:id')
  updateSubscription(@Param('id') id: string, @Body() dto: UpdateSubscriptionDto, @CurrentUser() user: RequestUser) {
    return this.service.updateSubscription(id, dto, user);
  }

  @Get('billing')
  billing() {
    return this.service.getBillingOverview();
  }

  @Post('billing/payments')
  recordPayment(@Body() dto: RecordPaymentDto, @CurrentUser() user: RequestUser) {
    return this.service.recordPayment(dto, user);
  }

  @Post('billing/refunds')
  createRefund(@Body() dto: CreateRefundRequestDto, @CurrentUser() user: RequestUser) {
    return this.service.createRefundRequest(dto, user);
  }

  @Patch('billing/refunds/:id')
  resolveRefund(@Param('id') id: string, @Body() dto: ResolveRefundDto, @CurrentUser() user: RequestUser) {
    return this.service.resolveRefund(id, dto, user);
  }

  @Get('revenue')
  revenue() {
    return this.service.getRevenueAnalytics();
  }

  @Get('modules')
  modules() {
    return this.service.listModules();
  }

  @Patch('modules/:key')
  updateModule(@Param('key') key: string, @Body() dto: UpdateModuleDto, @CurrentUser() user: RequestUser) {
    return this.service.updateModule(key, dto, user);
  }

  @Put('organizations/:orgId/modules/:moduleKey')
  setOrgModule(
    @Param('orgId') orgId: string,
    @Param('moduleKey') moduleKey: string,
    @Body() dto: SetOrgModuleDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.service.setOrganizationModule(orgId, moduleKey, dto, user);
  }

  @Get('support')
  support(@Query('status') status?: string) {
    return this.ops.listSupportTickets(status);
  }

  @Post('support')
  createTicket(@Body() dto: CreateTicketDto, @CurrentUser() user: RequestUser) {
    return this.ops.createTicket(dto, user);
  }

  @Patch('support/:id')
  updateTicket(@Param('id') id: string, @Body() dto: UpdateTicketDto, @CurrentUser() user: RequestUser) {
    return this.ops.updateTicket(id, dto, user);
  }

  @Post('support/:id/messages')
  addTicketMessage(@Param('id') id: string, @Body() dto: AddTicketMessageDto, @CurrentUser() user: RequestUser) {
    return this.ops.addTicketMessage(id, dto, user);
  }

  @Get('onboarding')
  onboarding() {
    return this.ops.listOnboarding();
  }

  @Post('onboarding')
  createOnboarding(@Body() dto: CreateOnboardingDto, @CurrentUser() user: RequestUser) {
    return this.ops.createOnboarding(dto, user);
  }

  @Patch('onboarding/:id')
  reviewOnboarding(@Param('id') id: string, @Body() dto: ReviewOnboardingDto, @CurrentUser() user: RequestUser) {
    return this.ops.reviewOnboarding(id, dto, user);
  }

  @Get('analytics')
  analytics() {
    return this.ops.getPlatformAnalytics();
  }

  @Get('notifications')
  notifications() {
    return this.ops.listNotifications();
  }

  @Post('notifications')
  sendNotification(@Body() dto: SendNotificationDto, @CurrentUser() user: RequestUser) {
    return this.ops.sendNotification(dto, user);
  }

  @Get('announcements')
  announcements() {
    return this.ops.listAnnouncements();
  }

  @Post('announcements')
  createAnnouncement(@Body() dto: CreateAnnouncementDto, @CurrentUser() user: RequestUser) {
    return this.ops.createAnnouncement(dto, user);
  }

  @Get('feature-flags')
  featureFlags() {
    return this.ops.listFeatureFlags();
  }

  @Patch('feature-flags/:key')
  updateFeatureFlag(@Param('key') key: string, @Body() dto: UpdateFeatureFlagDto, @CurrentUser() user: RequestUser) {
    return this.ops.updateFeatureFlag(key, dto, user);
  }

  @Get('security-centre')
  securityCentre() {
    return this.ops.getSecurityCentre();
  }

  @Patch('security-centre/sessions/:id/revoke')
  revokeSession(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.ops.revokeSession(id, user);
  }

  @Get('settings')
  settings() {
    return this.ops.listSettings();
  }

  @Put('settings')
  updateSetting(@Body() dto: UpdatePlatformSettingDto, @CurrentUser() user: RequestUser) {
    return this.ops.updateSetting(dto, user);
  }

  @Get('integrations')
  integrations() {
    return this.ops.listIntegrations();
  }

  @Patch('integrations/:key')
  updateIntegration(@Param('key') key: string, @Body() dto: UpdateIntegrationDto, @CurrentUser() user: RequestUser) {
    return this.ops.updateIntegration(key, dto, user);
  }

  @Get('cms')
  cms() {
    return this.ops.listCmsPages();
  }

  @Put('cms')
  upsertCms(@Body() dto: UpsertCmsPageDto, @CurrentUser() user: RequestUser) {
    return this.ops.upsertCmsPage(dto, user);
  }

  @Get('help')
  help() {
    return this.ops.listHelpArticles();
  }

  @Post('help')
  createHelp(@Body() dto: CreateHelpArticleDto, @CurrentUser() user: RequestUser) {
    return this.ops.createHelpArticle(dto, user);
  }

  @Get('data-recovery')
  dataRecovery() {
    return this.ops.listDataRecovery();
  }

  @Post('data-recovery')
  createRecovery(@Body() dto: CreateRecoveryRequestDto, @CurrentUser() user: RequestUser) {
    return this.ops.createRecoveryRequest(dto, user);
  }

  @Patch('data-recovery/:id')
  reviewRecovery(@Param('id') id: string, @Body() dto: ReviewRecoveryRequestDto, @CurrentUser() user: RequestUser) {
    return this.ops.reviewRecoveryRequest(id, dto, user);
  }
}
