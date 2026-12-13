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

export class CreatePlanDto {
  @IsString()
  @Length(2, 100)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNumber()
  @Min(0)
  monthlyPrice!: number;

  @IsNumber()
  @Min(0)
  quarterlyPrice!: number;

  @IsNumber()
  @Min(0)
  annualPrice!: number;

  @IsInt()
  @Min(0)
  @Max(90)
  trialDays!: number;

  @IsInt()
  @Min(1)
  maxStations!: number;

  @IsInt()
  @Min(1)
  maxUsers!: number;

  @IsInt()
  @Min(100)
  storageLimitMb!: number;

  @IsInt()
  @Min(1000)
  apiLimitMonthly!: number;

  @IsOptional()
  @IsArray()
  modules?: string[];

  @IsOptional()
  @IsString()
  supportLevel?: string;
}

export class AssignSubscriptionDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  planId!: string;

  @IsIn(['MONTHLY', 'QUARTERLY', 'ANNUAL'])
  billingCycle!: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL';

  @IsOptional()
  @IsIn(['TRIAL', 'ACTIVE'])
  status?: 'TRIAL' | 'ACTIVE';

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercent?: number;
}

export class UpdateSubscriptionDto {
  @IsOptional()
  @IsUUID()
  planId?: string;

  @IsOptional()
  @IsIn(['TRIAL', 'ACTIVE', 'EXPIRED', 'CANCELLED', 'PAUSED'])
  status?: 'TRIAL' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED' | 'PAUSED';

  @IsOptional()
  @IsIn(['MONTHLY', 'QUARTERLY', 'ANNUAL'])
  billingCycle?: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL';

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercent?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  extendDays?: number;
}

export class RecordPaymentDto {
  @IsUUID()
  organizationId!: string;

  @IsOptional()
  @IsUUID()
  subscriptionId?: string;

  @IsNumber()
  @Min(1)
  amount!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  taxAmount?: number;

  @IsIn(['UPI', 'CREDIT_CARD', 'DEBIT_CARD', 'NET_BANKING', 'WALLET', 'BANK_TRANSFER'])
  paymentMethod!: 'UPI' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'NET_BANKING' | 'WALLET' | 'BANK_TRANSFER';

  @IsOptional()
  @IsString()
  gateway?: string;

  @IsIn(['SUCCESS', 'FAILED', 'PENDING'])
  status!: 'SUCCESS' | 'FAILED' | 'PENDING';
}

export class CreateRefundRequestDto {
  @IsUUID()
  paymentId!: string;

  @IsNumber()
  @Min(1)
  amount!: number;

  @IsString()
  @Length(4, 300)
  reason!: string;
}

export class ResolveRefundDto {
  @IsIn(['APPROVED', 'REJECTED', 'PROCESSED'])
  status!: 'APPROVED' | 'REJECTED' | 'PROCESSED';
}

export class UpdateModuleDto {
  @IsOptional()
  @IsBoolean()
  isGloballyEnabled?: boolean;

  @IsOptional()
  @IsString()
  version?: string;
}

export class SetOrgModuleDto {
  @IsBoolean()
  isEnabled!: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  usageLimit?: number;
}

export class CreateTicketDto {
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsString()
  @Length(3, 180)
  subject!: string;

  @IsString()
  @Length(5, 3000)
  description!: string;

  @IsString()
  category!: string;

  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  priority!: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

export class UpdateTicketDto {
  @IsOptional()
  @IsIn(['OPEN', 'IN_PROGRESS', 'PENDING_RESPONSE', 'RESOLVED', 'CLOSED'])
  status?: 'OPEN' | 'IN_PROGRESS' | 'PENDING_RESPONSE' | 'RESOLVED' | 'CLOSED';

  @IsOptional()
  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

  @IsOptional()
  @IsUUID()
  assignedAdminId?: string;

  @IsOptional()
  @IsString()
  internalNotes?: string;

  @IsOptional()
  @IsString()
  resolutionNotes?: string;
}

export class AddTicketMessageDto {
  @IsString()
  @Length(1, 2000)
  body!: string;

  @IsOptional()
  @IsBoolean()
  isInternal?: boolean;
}

export class CreateOnboardingDto {
  @IsString()
  @Length(2, 140)
  organizationName!: string;

  @IsOptional()
  @IsString()
  legalName?: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsString()
  @Length(2, 120)
  ownerName!: string;

  @IsEmail()
  ownerEmail!: string;

  @IsOptional()
  @IsString()
  ownerPhone?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  stationCount?: number;

  @IsOptional()
  @IsUUID()
  requestedPlanId?: string;
}

export class ReviewOnboardingDto {
  @IsIn(['IN_REVIEW', 'DOCS_REQUESTED', 'APPROVED', 'REJECTED'])
  status!: 'IN_REVIEW' | 'DOCS_REQUESTED' | 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  reviewerNotes?: string;

  @IsOptional()
  @IsObject()
  checklist?: Record<string, boolean>;
}

export class CreateAnnouncementDto {
  @IsString()
  @Length(3, 180)
  title!: string;

  @IsString()
  @Length(5, 3000)
  body!: string;

  @IsString()
  category!: string;

  @IsOptional()
  @IsIn(['DRAFT', 'SCHEDULED', 'ACTIVE'])
  status?: 'DRAFT' | 'SCHEDULED' | 'ACTIVE';

  @IsOptional()
  @IsArray()
  targetRoles?: string[];
}

export class SendNotificationDto {
  @IsIn(['IN_APP', 'EMAIL', 'SMS', 'WHATSAPP'])
  channel!: 'IN_APP' | 'EMAIL' | 'SMS' | 'WHATSAPP';

  @IsString()
  category!: string;

  @IsString()
  @Length(2, 160)
  title!: string;

  @IsString()
  @Length(2, 1000)
  message!: string;

  @IsOptional()
  @IsUUID()
  organizationId?: string;
}

export class UpdateFeatureFlagDto {
  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  rolloutPercentage?: number;

  @IsOptional()
  @IsIn(['GLOBAL', 'PLAN', 'ORGANIZATION', 'REGION'])
  scopeType?: 'GLOBAL' | 'PLAN' | 'ORGANIZATION' | 'REGION';
}

export class UpdatePlatformSettingDto {
  @IsString()
  key!: string;

  @IsObject()
  value!: Record<string, unknown>;
}

export class UpdateIntegrationDto {
  @IsIn(['CONNECTED', 'NOT_CONFIGURED', 'DEGRADED'])
  status!: 'CONNECTED' | 'NOT_CONFIGURED' | 'DEGRADED';

  @IsOptional()
  @IsObject()
  configPublic?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  hasSecret?: boolean;
}

export class UpsertCmsPageDto {
  @IsString()
  slug!: string;

  @IsString()
  title!: string;

  @IsObject()
  content!: Record<string, unknown>;

  @IsOptional()
  @IsString()
  seoTitle?: string;

  @IsOptional()
  @IsString()
  seoDescription?: string;

  @IsIn(['PUBLISHED', 'DRAFT'])
  status!: 'PUBLISHED' | 'DRAFT';
}

export class CreateHelpArticleDto {
  @IsString()
  slug!: string;

  @IsString()
  title!: string;

  @IsIn(['USER', 'ADMIN', 'OWNER', 'MANAGER', 'ALL'])
  audience!: 'USER' | 'ADMIN' | 'OWNER' | 'MANAGER' | 'ALL';

  @IsString()
  category!: string;

  @IsString()
  summary!: string;

  @IsString()
  body!: string;
}

export class CreateRecoveryRequestDto {
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsIn(['BACKUP', 'RESTORE', 'EXPORT'])
  requestType!: 'BACKUP' | 'RESTORE' | 'EXPORT';

  @IsString()
  @Length(5, 500)
  reason!: string;

  @IsOptional()
  @IsString()
  targetPoint?: string;
}

export class ReviewRecoveryRequestDto {
  @IsIn(['APPROVED', 'REJECTED'])
  status!: 'APPROVED' | 'REJECTED';
}
