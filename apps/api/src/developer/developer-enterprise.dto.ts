import { IsArray, IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class CopilotQueryDto {
  @IsIn(['EXPLAIN', 'DIAGNOSE', 'ANALYSE', 'RECOMMEND'])
  mode!: 'EXPLAIN' | 'DIAGNOSE' | 'ANALYSE' | 'RECOMMEND';

  @IsString()
  @Length(3, 1500)
  prompt!: string;
}

export class GenerateReportDto {
  @IsIn(['DAILY_SUMMARY', 'WEEKLY_ENGINEERING', 'ERROR_ANALYSIS', 'PERFORMANCE', 'SECURITY', 'ENGINE_HEALTH', 'DEPLOYMENT_QUALITY'])
  reportType!:
    | 'DAILY_SUMMARY'
    | 'WEEKLY_ENGINEERING'
    | 'ERROR_ANALYSIS'
    | 'PERFORMANCE'
    | 'SECURITY'
    | 'ENGINE_HEALTH'
    | 'DEPLOYMENT_QUALITY';
}

export class CreateIntegrationDto {
  @IsString()
  @Length(2, 60)
  key!: string;

  @IsString()
  @Length(2, 120)
  name!: string;

  @IsIn(['DEVELOPMENT', 'CLOUD_INFRA', 'OBSERVABILITY', 'DATABASE', 'BUSINESS'])
  category!: 'DEVELOPMENT' | 'CLOUD_INFRA' | 'OBSERVABILITY' | 'DATABASE' | 'BUSINESS';

  @IsString()
  @Length(2, 80)
  provider!: string;

  @IsOptional()
  @IsString()
  endpointUrl?: string;

  @IsOptional()
  @IsString()
  webhookUrl?: string;

  @IsOptional()
  @IsString()
  authMode?: string;

  @IsOptional()
  @IsString()
  secretValue?: string;

  @IsOptional()
  @IsObject()
  configPublic?: Record<string, unknown>;
}

export class RotateIntegrationSecretDto {
  @IsString()
  @Length(6, 500)
  secretValue!: string;
}

export class CreateWorkflowDto {
  @IsString()
  @Length(2, 120)
  name!: string;

  @IsString()
  @Length(4, 500)
  description!: string;

  @IsIn(['MANUAL', 'SCHEDULE', 'THRESHOLD', 'WEBHOOK', 'DATABASE_EVENT'])
  triggerType!: 'MANUAL' | 'SCHEDULE' | 'THRESHOLD' | 'WEBHOOK' | 'DATABASE_EVENT';

  @IsArray()
  blocks!: Array<{ id: string; type: string; label: string; config?: Record<string, unknown> }>;

  @IsOptional()
  @IsBoolean()
  selfHealingEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  requiresApproval?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5)
  maxRetries?: number;
}

export class RegisterEventStreamDto {
  @IsString()
  @Length(3, 120)
  eventType!: string;

  @IsString()
  @Length(2, 60)
  producerService!: string;

  @IsArray()
  consumerServices!: string[];

  @IsOptional()
  @IsString()
  schemaVersion?: string;

  @IsOptional()
  @IsString()
  queueName?: string;

  @IsOptional()
  @IsObject()
  schemaDefinition?: Record<string, unknown>;
}

export class PublishTestEventDto {
  @IsString()
  eventType!: string;

  @IsOptional()
  @IsString()
  consumerService?: string;

  @IsOptional()
  @IsBoolean()
  simulateFailure?: boolean;

  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;
}

export class RunDevSecOpsScanDto {
  @IsIn(['SAST', 'DAST', 'SCA', 'SECRET_SCAN', 'CONTAINER', 'SBOM', 'CERTIFICATES'])
  scanType!: 'SAST' | 'DAST' | 'SCA' | 'SECRET_SCAN' | 'CONTAINER' | 'SBOM' | 'CERTIFICATES';

  @IsOptional()
  @IsString()
  targetScope?: string;
}

export class CreateSecurityIncidentDto {
  @IsString()
  @Length(3, 180)
  title!: string;

  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  severity!: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  remediationPlan?: string;
}

export class UpdateSecurityIncidentDto {
  @IsOptional()
  @IsIn(['OPEN', 'INVESTIGATING', 'REMEDIATING', 'APPROVED', 'RESOLVED'])
  status?: 'OPEN' | 'INVESTIGATING' | 'REMEDIATING' | 'APPROVED' | 'RESOLVED';

  @IsOptional()
  @IsString()
  remediationPlan?: string;

  @IsOptional()
  @IsString()
  resolutionReport?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class RunTestSuiteDto {
  @IsIn(['UNIT', 'INTEGRATION', 'E2E', 'CONTRACT', 'SECURITY'])
  suiteType!: 'UNIT' | 'INTEGRATION' | 'E2E' | 'CONTRACT' | 'SECURITY';

  @IsOptional()
  @IsString()
  suiteName?: string;
}

export class UpdateFeatureFlagTechDto {
  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  rolloutPercentage?: number;
}

export class CreateWorkspaceTaskDto {
  @IsString()
  @Length(3, 160)
  title!: string;

  @IsIn(['ENGINEERING', 'CODE_REVIEW', 'ADR', 'RUNBOOK', 'PATCH'])
  taskType!: 'ENGINEERING' | 'CODE_REVIEW' | 'ADR' | 'RUNBOOK' | 'PATCH';

  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  priority!: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

  @IsOptional()
  @IsString()
  branchName?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateWorkspaceTaskDto {
  @IsIn(['OPEN', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'])
  status!: 'OPEN' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';
}
