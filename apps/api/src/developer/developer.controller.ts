import { Body, Controller, Get, Headers, Inject, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { GlobalRoles } from '../common/global-roles.decorator';
import { GlobalRolesGuard } from '../common/global-roles.guard';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RequestUser } from '../common/types';
import {
  ApiTestRequestDto,
  CreateBackupDto,
  CreateDeploymentDto,
  CreateDeveloperMemberDto,
  CreateIncidentDto,
  EngineActionDto,
  ExecuteEngineWorkloadDto,
  ExecuteRestoreDto,
  QueryAnalyzeDto,
  UpdateAlertDto,
  UpdateDeveloperMemberDto,
  UpdateDeveloperPreferencesDto,
  UpdateEngineDto,
  UpdateErrorLogDto,
  UpdateIncidentDto,
  UpsertEnvironmentConfigDto,
} from './developer.dto';
import { DeveloperOpsService } from './developer-ops.service';
import { DeveloperService } from './developer.service';

@Controller('developer')
@UseGuards(JwtAuthGuard, GlobalRolesGuard)
@GlobalRoles('DEVELOPER')
export class DeveloperController {
  constructor(
    @Inject(DeveloperService) private readonly developer: DeveloperService,
    @Inject(DeveloperOpsService) private readonly ops: DeveloperOpsService,
  ) {}

  @Get('overview')
  overview() {
    return this.developer.overview();
  }

  @Get('infrastructure')
  infrastructure() {
    return this.developer.infrastructure();
  }

  @Get('engines')
  engines() {
    return this.developer.listEngines();
  }

  @Patch('engines/:key')
  updateEngine(@Param('key') key: string, @Body() dto: UpdateEngineDto, @CurrentUser() user: RequestUser) {
    return this.developer.updateEngine(key, dto, user);
  }

  @Post('engines/:key/action')
  triggerEngineAction(@Param('key') key: string, @Body() dto: EngineActionDto, @CurrentUser() user: RequestUser) {
    return this.developer.triggerEngineAction(key, dto, user);
  }

  @Post('engines/:key/execute')
  executeEngineWorkload(
    @Param('key') key: string,
    @Body() dto: ExecuteEngineWorkloadDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.developer.executeEngineWorkload(key, dto, user);
  }

  @Get('apis')
  apis() {
    return this.developer.getApiConsoleOverview();
  }

  @Post('apis/test')
  testApi(
    @Body() dto: ApiTestRequestDto,
    @Headers('authorization') authHeader: string | undefined,
    @CurrentUser() user: RequestUser,
  ) {
    return this.developer.testInternalApiEndpoint(dto, authHeader, user);
  }

  @Get('databases')
  databases() {
    return this.ops.getDatabasesOverview();
  }

  @Post('databases/query-analyze')
  analyzeQuery(@Body() dto: QueryAnalyzeDto, @CurrentUser() user: RequestUser) {
    return this.ops.analyzeReadOnlyQuery(dto, user);
  }

  @Post('databases/integrity-check')
  integrityCheck(@CurrentUser() user: RequestUser) {
    return this.ops.runDataIntegrityCheck(user);
  }

  @Get('logs')
  logs(@Query('source') source?: string, @Query('severity') severity?: string) {
    return this.ops.getLogsAndErrors(source, severity);
  }

  @Patch('logs/:id')
  updateLog(@Param('id') id: string, @Body() dto: UpdateErrorLogDto, @CurrentUser() user: RequestUser) {
    return this.ops.updateErrorLog(id, dto, user);
  }

  @Get('versions')
  versions() {
    return this.developer.getVersionAndGitInfo();
  }

  @Get('environments')
  environments() {
    return this.ops.listEnvironments();
  }

  @Put('environments')
  upsertEnvironment(@Body() dto: UpsertEnvironmentConfigDto, @CurrentUser() user: RequestUser) {
    return this.ops.upsertEnvironmentConfig(dto, user);
  }

  @Get('jobs')
  jobs() {
    return this.ops.listJobs();
  }

  @Post('jobs/:id/run')
  runJob(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.ops.runJob(id, user);
  }

  @Patch('jobs/:id')
  toggleJob(@Param('id') id: string, @Body() body: { isEnabled: boolean }, @CurrentUser() user: RequestUser) {
    return this.ops.toggleJob(id, Boolean(body.isEnabled), user);
  }

  @Get('security')
  security() {
    return this.ops.getSecurityOverview();
  }

  @Get('incidents')
  incidentsAndAlerts() {
    return this.ops.listIncidentsAndAlerts();
  }

  @Post('incidents')
  createIncident(@Body() dto: CreateIncidentDto, @CurrentUser() user: RequestUser) {
    return this.ops.createIncident(dto, user);
  }

  @Patch('incidents/:id')
  updateIncident(@Param('id') id: string, @Body() dto: UpdateIncidentDto, @CurrentUser() user: RequestUser) {
    return this.ops.updateIncident(id, dto, user);
  }

  @Patch('alerts/:id')
  updateAlert(@Param('id') id: string, @Body() dto: UpdateAlertDto, @CurrentUser() user: RequestUser) {
    return this.ops.updateAlert(id, dto, user);
  }

  @Get('backups')
  backups() {
    return this.ops.listBackupsAndRecovery();
  }

  @Post('backups')
  createBackup(@Body() dto: CreateBackupDto, @CurrentUser() user: RequestUser) {
    return this.ops.createBackup(dto, user);
  }

  @Post('backups/:id/verify')
  verifyBackup(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.ops.verifyBackup(id, user);
  }

  @Post('backups/restore-execute')
  executeRestore(@Body() dto: ExecuteRestoreDto, @CurrentUser() user: RequestUser) {
    return this.ops.executeRestore(dto, user);
  }

  @Get('deployments')
  deployments() {
    return this.ops.listDeployments();
  }

  @Post('deployments')
  createDeployment(@Body() dto: CreateDeploymentDto, @CurrentUser() user: RequestUser) {
    return this.ops.createDeployment(dto, user);
  }

  @Post('deployments/:id/approve')
  approveDeployment(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.ops.approveDeployment(id, user);
  }

  @Post('deployments/:id/deploy')
  executeDeployment(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.ops.executeDeployment(id, user);
  }

  @Post('deployments/:id/rollback')
  rollbackDeployment(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.ops.rollbackDeployment(id, user);
  }

  @Get('team')
  team() {
    return this.ops.listDeveloperTeam();
  }

  @Post('team')
  createTeamMember(@Body() dto: CreateDeveloperMemberDto, @CurrentUser() user: RequestUser) {
    return this.ops.createDeveloperMember(dto, user);
  }

  @Patch('team/:id')
  updateTeamMember(@Param('id') id: string, @Body() dto: UpdateDeveloperMemberDto, @CurrentUser() user: RequestUser) {
    return this.ops.updateDeveloperMember(id, dto, user);
  }

  @Get('tools/dependency-graph')
  dependencyGraph() {
    return this.developer.getDependencyGraph();
  }

  @Get('settings')
  settings(@CurrentUser() user: RequestUser) {
    return this.ops.getDeveloperPreferences(user);
  }

  @Put('settings')
  updateSettings(@CurrentUser() user: RequestUser, @Body() dto: UpdateDeveloperPreferencesDto) {
    return this.ops.updateDeveloperPreferences(user, dto);
  }
}
