import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PLAN_KEY_PATTERN } from '../../../../gateway/billing/dto/billing.dto';
import {
  BILLING_RULES as RULES,
  PAYMENT_STATUSES,
  STATEMENT_DESCRIPTOR_PATTERN,
  SUBSCRIPTION_STATUSES,
} from '../../../subscriptions/billing.constants';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class PlanLimitsDto {
  @ApiProperty({ example: 5, nullable: true, description: 'Null: unlimited.' })
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(RULES.limitMax)
  partnerRequestsPerWeek!: number | null;

  @ApiProperty({ example: 0, description: '0: can’t create a study group.' })
  @IsInt()
  @Min(0)
  @Max(RULES.limitMax)
  studyGroupsMax!: number;

  @ApiProperty({ example: 60, nullable: true, description: 'Null: unlimited (fair use).' })
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(RULES.limitMax)
  videoMinutesPerMonth!: number | null;

  @ApiProperty({ example: null, nullable: true })
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(744)
  videoFairUseHours!: number | null;

  @ApiProperty({ example: false }) @IsBoolean() prioritySupport!: boolean;

  @ApiProperty({ example: null, nullable: true, description: 'Null: not included.' })
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(2)
  @Max(50)
  groupMockSize!: number | null;

  @ApiProperty({ example: false }) @IsBoolean() examinerPractice!: boolean;
}

export class UpdatePlanDto {
  @ApiPropertyOptional({ example: 'Plus', maxLength: RULES.nameMax })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.nameMax)
  name?: string;

  @ApiPropertyOptional({ example: 'For preparing seriously with partners' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.descriptionMax)
  description?: string;

  @ApiPropertyOptional({ example: 'Most popular', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(RULES.badgeMax)
  badge?: string | null;

  @ApiPropertyOptional({ example: null, nullable: true, description: 'e.g. "Coming in 2027".' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(RULES.comingSoonMax)
  comingSoonLabel?: string | null;

  @ApiPropertyOptional({ example: true }) @IsOptional() @IsBoolean() isVisible?: boolean;

  @ApiPropertyOptional({ example: 999, nullable: true, description: 'US cents; null: none.' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(RULES.minPriceCents)
  @Max(RULES.maxPriceCents)
  monthlyPriceCents?: number | null;

  @ApiPropertyOptional({ example: 9588, nullable: true, description: 'US cents; null: none.' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(RULES.minPriceCents)
  @Max(RULES.maxPriceCents)
  yearlyPriceCents?: number | null;

  @ApiPropertyOptional({ type: [String], example: ['Unlimited partner requests'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(RULES.maxFeatures)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(RULES.featureMax, { each: true })
  features?: string[];

  @ApiPropertyOptional({ type: PlanLimitsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PlanLimitsDto)
  limits?: PlanLimitsDto;

  @ApiPropertyOptional({ example: 'New pricing agreed', maxLength: RULES.reasonMax })
  @IsOptional()
  @IsString()
  @MaxLength(RULES.reasonMax)
  reason?: string;
}

export class CreatePlanDto extends UpdatePlanDto {
  @ApiProperty({ example: 'team', pattern: PLAN_KEY_PATTERN.source, description: 'Never changes.' })
  @IsString()
  @Matches(PLAN_KEY_PATTERN)
  key!: string;

  @ApiProperty({ example: 'Team' })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.nameMax)
  declare name: string;

  @ApiProperty({ type: PlanLimitsDto })
  @ValidateNested()
  @Type(() => PlanLimitsDto)
  declare limits: PlanLimitsDto;
}

export class ReorderPlansDto {
  @ApiProperty({ type: [String], description: 'Every plan once, in the new order.' })
  @IsArray()
  @ArrayMaxSize(RULES.maxPlans * 4)
  @IsUUID('all', { each: true })
  planIds!: string[];
}

export class BillingReasonDto {
  @ApiProperty({ example: 'The candidate asked us to.', minLength: RULES.reasonMin })
  @Transform(trim)
  @IsString()
  @MinLength(RULES.reasonMin)
  @MaxLength(RULES.reasonMax)
  reason!: string;
}

class PageDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: RULES.pageSize, maximum: RULES.maxPageSize })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPageSize)
  pageSize?: number;

  @ApiPropertyOptional({ example: 'Amara', description: 'Name or email.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class SubscriptionsQueryDto extends PageDto {
  @ApiPropertyOptional({ enum: ['all', ...SUBSCRIPTION_STATUSES] })
  @IsOptional()
  @IsIn(['all', ...SUBSCRIPTION_STATUSES])
  status?: string;

  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() planId?: string;
}

const TRANSACTION_STATUSES = [...PAYMENT_STATUSES, 'canceled'] as const;

export class TransactionsQueryDto extends PageDto {
  @ApiPropertyOptional({ enum: ['all', 'payment', 'refund'] })
  @IsOptional()
  @IsIn(['all', 'payment', 'refund'])
  type?: 'all' | 'payment' | 'refund';

  @ApiPropertyOptional({ enum: TRANSACTION_STATUSES })
  @IsOptional()
  @IsIn(TRANSACTION_STATUSES)
  status?: string;
}

export class OverridesQueryDto extends PageDto {
  @ApiPropertyOptional({ enum: ['active', 'ended', 'all'] })
  @IsOptional()
  @IsIn(['active', 'ended', 'all'])
  status?: 'active' | 'ended' | 'all';
}

export class RefundDto extends BillingReasonDto {
  @ApiProperty({ example: 999, description: 'US cents, up to what is left to refund.' })
  @IsInt()
  @Min(1)
  @Max(RULES.maxPriceCents)
  amountCents!: number;
}

export class GrantOverrideDto extends BillingReasonDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() userId!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() planId!: string;

  @ApiProperty({
    example: 30,
    nullable: true,
    description: 'Null: until an administrator ends it.',
  })
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(RULES.overrideDays.min)
  @Max(RULES.overrideDays.max)
  days!: number | null;
}

export class UpdateBillingSettingsDto {
  @ApiPropertyOptional({ example: 0, minimum: 0, maximum: RULES.trialDays.max })
  @IsOptional()
  @IsInt()
  @Min(RULES.trialDays.min)
  @Max(RULES.trialDays.max)
  trialDays?: number;

  @ApiPropertyOptional({ example: 7, minimum: 0, maximum: RULES.gracePeriodDays.max })
  @IsOptional()
  @IsInt()
  @Min(RULES.gracePeriodDays.min)
  @Max(RULES.gracePeriodDays.max)
  gracePeriodDays?: number;

  @ApiPropertyOptional({ example: 'STUDIPOD', minLength: 5, maxLength: 22 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(RULES.statementDescriptor.min)
  @MaxLength(RULES.statementDescriptor.max)
  @Matches(STATEMENT_DESCRIPTOR_PATTERN)
  statementDescriptor?: string;

  @ApiPropertyOptional({ example: true }) @IsOptional() @IsBoolean() showYearly?: boolean;

  @ApiPropertyOptional({ example: 'billing@studipod.com', description: 'Or "" for none.' })
  @IsOptional()
  @Transform(trim)
  @ValidateIf((_, value) => value !== '')
  @IsEmail()
  @MaxLength(254)
  supportEmail?: string;

  @ApiPropertyOptional({ example: 'Longer grace period agreed' })
  @IsOptional()
  @IsString()
  @MaxLength(RULES.reasonMax)
  reason?: string;
}

export class BillingCodeDto {
  @ApiProperty({ example: '482913' })
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}
