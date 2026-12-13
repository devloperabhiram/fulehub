import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';

export class UpdateEngineDto {
  @IsOptional()
  @IsString()
  healthUrl?: string;

  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsIn(['AUTO', 'MAINTENANCE', 'STOPPED'])
  statusOverride?: 'AUTO' | 'MAINTENANCE' | 'STOPPED';

  @IsOptional()
  @IsObject()
  configPublic?: Record<string, unknown>;
}

export class EngineActionDto {
  @IsIn(['PROBE_HEALTH', 'RESTART_SIGNAL', 'START_SIGNAL', 'STOP_SIGNAL', 'DIAGNOSTICS'])
  action!: 'PROBE_HEALTH' | 'RESTART_SIGNAL' | 'START_SIGNAL' | 'STOP_SIGNAL' | 'DIAGNOSTICS';

  @IsOptional()
  @IsString()
  reason?: string;
}

export class ExecuteEngineWorkloadDto {
  @IsString()
  @Length(2, 100)
  route!: string;

  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;
}

export class ApiTestRequestDto {
  @IsIn(['GET', 'POST', 'PATCH', 'PUT', 'DELETE'])
  method!: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

  @IsString()
  @Length(1, 300)
  path!: string;

  @IsOptional()
  @IsString()
  bodyJson?: string;
}

export class QueryAnalyzeDto {
  @IsString()
  @Length(6, 2000)
  sql!: string;

  @IsOptional()
  @IsBoolean()
  explain?: boolean;
}

export class UpdateErrorLogDto {
  @IsIn(['OPEN', 'ACKNOWLEDGED', 'RESOLVED'])
  status!: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';

  @IsOptional()
  @IsString()
  assignedTo?: string;
}

export class UpsertEnvironmentConfigDto {
  @IsIn(['DEVELOPMENT', 'TESTING', 'STAGING', 'PRODUCTION'])
  envName!: 'DEVELOPMENT' | 'TESTING' | 'STAGING' | 'PRODUCTION';

  @IsString()
  @Length(2, 120)
  configKey!: string;

  @IsString()
  @Length(1, 2000)
  configValue!: string;

  @IsOptional()
  @IsBoolean()
  isSecret?: boolean;

  @IsOptional()
  @IsString()
  serviceScope?: string;
}

export class CreateIncidentDto {
  @IsString()
  @Length(3, 180)
  title!: string;

  @IsIn(['SEV1', 'SEV2', 'SEV3', 'SEV4'])
  severity!: 'SEV1' | 'SEV2' | 'SEV3' | 'SEV4';

  @IsString()
  serviceKey!: string;

  @IsOptional()
  @IsString()
  rootCause?: string;
}

export class UpdateIncidentDto {
  @IsOptional()
  @IsIn(['OPEN', 'INVESTIGATING', 'MITIGATED', 'RESOLVED'])
  status?: 'OPEN' | 'INVESTIGATING' | 'MITIGATED' | 'RESOLVED';

  @IsOptional()
  @IsString()
  rootCause?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class UpdateAlertDto {
  @IsIn(['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED'])
  status!: 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';
}

export class CreateBackupDto {
  @IsIn(['POSTGRES_FULL', 'CONFIG_SNAPSHOT', 'SCHEMA_DUMP'])
  backupType!: 'POSTGRES_FULL' | 'CONFIG_SNAPSHOT' | 'SCHEMA_DUMP';

  @IsOptional()
  @IsString()
  note?: string;
}

export class ExecuteRestoreDto {
  @IsString()
  backupId!: string;

  @IsOptional()
  @IsString()
  recoveryRequestId?: string;

  @IsString()
  confirmPhrase!: string;
}

export class CreateDeploymentDto {
  @IsString()
  @Length(2, 40)
  version!: string;

  @IsIn(['STAGING', 'PRODUCTION'])
  environment!: 'STAGING' | 'PRODUCTION';

  @IsOptional()
  @IsString()
  gitBranch?: string;

  @IsOptional()
  @IsString()
  commitSha?: string;

  @IsOptional()
  @IsString()
  releaseNotes?: string;

  @IsOptional()
  @IsString()
  rollbackVersion?: string;

  @IsOptional()
  @IsBoolean()
  backupVerified?: boolean;
}

export class CreateDeveloperMemberDto {
  @IsString()
  @Length(2, 120)
  fullName!: string;

  @IsEmail()
  email!: string;

  @IsString()
  developerRole!: string;

  @IsOptional()
  @IsArray()
  permissions?: string[];
}

export class UpdateDeveloperMemberDto {
  @IsOptional()
  @IsString()
  developerRole?: string;

  @IsOptional()
  @IsArray()
  permissions?: string[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateDeveloperPreferencesDto {
  @IsOptional()
  @IsString()
  themeAccent?: string;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(300)
  refreshIntervalSec?: number;

  @IsOptional()
  @IsIn(['DEVELOPMENT', 'TESTING', 'STAGING', 'PRODUCTION'])
  defaultEnvironment?: 'DEVELOPMENT' | 'TESTING' | 'STAGING' | 'PRODUCTION';

  @IsOptional()
  @IsBoolean()
  sidebarCollapsed?: boolean;

  @IsOptional()
  @IsBoolean()
  compactTelemetry?: boolean;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(1440)
  sessionTimeoutMin?: number;
}
