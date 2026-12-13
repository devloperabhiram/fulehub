import { IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateOrganizationDto {
  @IsString() @MinLength(2) @MaxLength(120)
  name!: string;

  @IsString() @MinLength(3) @MaxLength(80) @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;

  @IsString() @MinLength(2) @MaxLength(100)
  ownerFullName!: string;

  @IsEmail()
  ownerEmail!: string;

  @IsOptional() @IsString() @MaxLength(120)
  stationName?: string;

  @IsOptional() @IsString() @MaxLength(24) @Matches(/^[A-Za-z0-9_-]+$/)
  stationCode?: string;

  @IsOptional() @IsString() @MaxLength(160)
  legalName?: string;

  @IsOptional() @IsString() @MaxLength(30)
  gstin?: string;

  @IsOptional() @IsString() @MaxLength(30)
  ownerPhone?: string;

  @IsOptional() @IsString() @MaxLength(80)
  state?: string;

  @IsOptional() @IsString() @MaxLength(80)
  city?: string;
}

export class UpdateOrganizationDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120)
  name?: string;

  @IsOptional() @IsString() @MinLength(3) @MaxLength(80) @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug?: string;

  @IsOptional() @IsIn(['ACTIVE', 'SUSPENDED', 'INACTIVE'])
  status?: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';

  @IsOptional() @IsIn(['PENDING', 'VERIFIED', 'REJECTED'])
  verificationStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED';

  @IsOptional() @IsString() @MaxLength(160)
  legalName?: string;

  @IsOptional() @IsString() @MaxLength(30)
  gstin?: string;

  @IsOptional() @IsString() @MaxLength(80)
  state?: string;

  @IsOptional() @IsString() @MaxLength(80)
  city?: string;
}

export class CreateStationDto {
  @IsString() @MinLength(2) @MaxLength(120)
  name!: string;

  @IsString() @MinLength(2) @MaxLength(24) @Matches(/^[A-Za-z0-9_-]+$/)
  code!: string;

  @IsOptional() @IsString() @MaxLength(240)
  address?: string;
}

export class UpdateStationDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120)
  name?: string;

  @IsOptional() @IsString() @MaxLength(240)
  address?: string;

  @IsOptional() @IsIn(['ACTIVE', 'SUSPENDED', 'INACTIVE'])
  status?: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';
}
