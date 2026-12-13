import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';

export class RequestUploadUrlDto {
  @IsOptional()
  @IsUUID('4')
  organizationId?: string;

  @IsOptional()
  @IsUUID('4')
  stationId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(180)
  fileName!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  contentType!: string;

  @IsInt()
  @Min(1)
  @Max(10 * 1024 * 1024)
  sizeBytes!: number;

  @IsOptional()
  @IsIn(['GENERAL', 'LICENSE', 'INVOICE', 'SAFETY', 'IDENTITY', 'SUPPORT'])
  category?: 'GENERAL' | 'LICENSE' | 'INVOICE' | 'SAFETY' | 'IDENTITY' | 'SUPPORT';
}
