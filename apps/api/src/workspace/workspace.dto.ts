import { IsBoolean, IsOptional, IsUUID } from 'class-validator';

export class UpdatePreferencesDto {
  @IsOptional()
  @IsBoolean()
  reducedMotion?: boolean;

  @IsOptional()
  @IsBoolean()
  compactTables?: boolean;

  @IsOptional()
  @IsBoolean()
  notificationsEnabled?: boolean;

  @IsOptional()
  @IsUUID('4')
  defaultStationId?: string | null;
}

export class PresenceHeartbeatDto {
  @IsOptional()
  @IsBoolean()
  online?: boolean;
}
