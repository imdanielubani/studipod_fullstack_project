import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import {
  BILLING_INTERVALS,
  BILLING_RULES as RULES,
  type BillingIntervalValue,
} from '../../../modules/subscriptions/billing.constants';

export const PLAN_KEY_PATTERN = /^[a-z][a-z0-9-]{1,39}$/;

export class StartCheckoutDto {
  @ApiProperty({ example: 'plus', pattern: PLAN_KEY_PATTERN.source })
  @IsString()
  @Matches(PLAN_KEY_PATTERN)
  planKey!: string;

  @ApiProperty({ example: 'month', enum: BILLING_INTERVALS })
  @IsIn(BILLING_INTERVALS)
  interval!: BillingIntervalValue;
}

export class BillingPageQueryDto {
  @ApiPropertyOptional({ example: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: RULES.pageSize, minimum: 1, maximum: RULES.maxPageSize })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPageSize)
  pageSize?: number;
}
