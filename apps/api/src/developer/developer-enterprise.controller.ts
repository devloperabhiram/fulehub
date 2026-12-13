import { Body, Controller, Get, Inject, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { GlobalRoles } from '../common/global-roles.decorator';
import { GlobalRolesGuard } from '../common/global-roles.guard';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RequestUser } from '../common/types';
import {
  CopilotQueryDto,
  CreateIntegrationDto,
  CreateSecurityIncidentDto,
  CreateWorkflowDto,
  CreateWorkspaceTaskDto,
  GenerateReportDto,
  PublishTestEventDto,
  RegisterEventStreamDto,
  RotateIntegrationSecretDto,
  RunDevSecOpsScanDto,
  RunTestSuiteDto,
  UpdateFeatureFlagTechDto,
  UpdateSecurityIncidentDto,
  UpdateWorkspaceTaskDto,
} from './developer-enterprise.dto';
import { DeveloperEnterpriseService } from './developer-enterprise.service';
import { DeveloperIntelligenceService } from './developer-intelligence.service';

@Controller('developer')
@UseGuards(JwtAuthGuard, GlobalRolesGuard)
@GlobalRoles('DEVELOPER')
export class DeveloperEnterpriseController {
  constructor(
    @Inject(DeveloperIntelligenceService) private readonly intelligence: DeveloperIntelligenceService,
    @Inject(DeveloperEnterpriseService) private readonly enterprise: DeveloperEnterpriseService,
  ) {}

  @Get('copilot')
  copilotOverview() {
    return this.intelligence.getCopilotOverview();
  }

  @Post('copilot/ask')
  askCopilot(@Body() dto: CopilotQueryDto, @CurrentUser() user: RequestUser) {
    return this.intelligence.askCopilot(dto, user);
  }

  @Post('copilot/report')
  generateReport(@Body() dto: GenerateReportDto, @CurrentUser() user: RequestUser) {
    return this.intelligence.generateTechnicalReport(dto, user);
  }

  @Get('observability')
  observability() {
    return this.intelligence.getObservabilityOverview();
  }

  @Get('databases/intelligence')
  databaseIntelligence() {
    return this.intelligence.getDatabaseIntelligence();
  }

  @Get('capacity')
  capacityAndCost() {
    return this.intelligence.getCapacityAndCost();
  }

  @Get('integrations')
  integrations() {
    return this.enterprise.listIntegrations();
  }

  @Post('integrations')
  createIntegration(@Body() dto: CreateIntegrationDto, @CurrentUser() user: RequestUser) {
    return this.enterprise.createIntegration(dto, user);
  }

  @Post('integrations/:key/test')
  testIntegration(@Param('key') key: string, @CurrentUser() user: RequestUser) {
    return this.enterprise.testIntegration(key, user);
  }

  @Post('integrations/:key/disconnect')
  disconnectIntegration(@Param('key') key: string, @CurrentUser() user: RequestUser) {
    return this.enterprise.disconnectIntegration(key, user);
  }

  @Post('integrations/:key/rotate-secret')
  rotateSecret(
    @Param('key') key: string,
    @Body() dto: RotateIntegrationSecretDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.enterprise.rotateIntegrationSecret(key, dto, user);
  }

  @Get('workflows')
  workflows() {
    return this.enterprise.listWorkflows();
  }

  @Post('workflows')
  createWorkflow(@Body() dto: CreateWorkflowDto, @CurrentUser() user: RequestUser) {
    return this.enterprise.createWorkflow(dto, user);
  }

  @Post('workflows/:id/run')
  runWorkflow(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.enterprise.runWorkflow(id, user);
  }

  @Post('workflows/runs/:runId/approve')
  approveWorkflowRun(@Param('runId') runId: string, @CurrentUser() user: RequestUser) {
    return this.enterprise.approveWorkflowRun(runId, user);
  }

  @Get('events')
  events() {
    return this.enterprise.listEventsAndQueues();
  }

  @Post('events/streams')
  registerEventStream(@Body() dto: RegisterEventStreamDto, @CurrentUser() user: RequestUser) {
    return this.enterprise.registerEventStream(dto, user);
  }

  @Post('events/publish-test')
  publishTestEvent(@Body() dto: PublishTestEventDto, @CurrentUser() user: RequestUser) {
    return this.enterprise.publishTestEvent(dto, user);
  }

  @Post('events/logs/:id/replay')
  replayEvent(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.enterprise.replayDeadLetterEvent(id, user);
  }

  @Get('devsecops')
  devSecOps() {
    return this.enterprise.getDevSecOpsOverview();
  }

  @Post('devsecops/scans')
  runSecurityScan(@Body() dto: RunDevSecOpsScanDto, @CurrentUser() user: RequestUser) {
    return this.enterprise.runSecurityScan(dto, user);
  }

  @Post('devsecops/incidents')
  createSecurityIncident(@Body() dto: CreateSecurityIncidentDto, @CurrentUser() user: RequestUser) {
    return this.enterprise.createSecurityIncident(dto, user);
  }

  @Patch('devsecops/incidents/:id')
  updateSecurityIncident(
    @Param('id') id: string,
    @Body() dto: UpdateSecurityIncidentDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.enterprise.updateSecurityIncident(id, dto, user);
  }

  @Get('testing')
  testing() {
    return this.enterprise.listTestRuns();
  }

  @Post('testing/run')
  executeTestSuite(@Body() dto: RunTestSuiteDto, @CurrentUser() user: RequestUser) {
    return this.enterprise.executeTestSuite(dto, user);
  }

  @Get('feature-flags')
  featureFlags() {
    return this.enterprise.listFeatureFlags();
  }

  @Patch('feature-flags/:key')
  updateFeatureFlag(
    @Param('key') key: string,
    @Body() dto: UpdateFeatureFlagTechDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.enterprise.updateFeatureFlag(key, dto, user);
  }

  @Get('packages-compliance')
  packagesAndCompliance() {
    return this.enterprise.getPackagesAndCompliance();
  }

  @Get('workspace-tasks')
  workspaceTasks() {
    return this.enterprise.listWorkspaceTasks();
  }

  @Post('workspace-tasks')
  createWorkspaceTask(@Body() dto: CreateWorkspaceTaskDto, @CurrentUser() user: RequestUser) {
    return this.enterprise.createWorkspaceTask(dto, user);
  }

  @Patch('workspace-tasks/:id')
  updateWorkspaceTask(
    @Param('id') id: string,
    @Body() dto: UpdateWorkspaceTaskDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.enterprise.updateWorkspaceTask(id, dto, user);
  }
}
