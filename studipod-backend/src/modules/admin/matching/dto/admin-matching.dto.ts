import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  SORT_OPTIONS,
  WEEKDAYS,
  type SortOption,
  type Weekday,
} from '../../../matching/matching.constants';
import {
  ACTIVITY_PERIODS,
  ADMIN_MATCHING_RULES,
  REQUEST_STATUSES,
  type ActivityPeriod,
  type RequestStatus,
} from '../admin-matching.constants';

// Types and presence are checked here; ranges and the rules between fields are checked
// by checkMatchingSettings so every problem comes back with the same issue names.

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

/**
 * The score factors. Partners are found by exam, so there is no `profession` weight any more
 * (removed December 2026): sending one is refused with VALIDATION_FAILED
 * (`weights.profession`, `whitelistValidation`) rather than silently ignored, because the
 * other weights would then no longer add up to 100.
 */
export class MatchingWeightsDto {
  @ApiProperty({ example: 25, description: 'Same exam; more when the exam month matches too.' })
  @IsInt()
  exam!: number;
  @ApiProperty({ example: 25, description: 'Exam days and parts of the day in common.' })
  @IsInt()
  availability!: number;
  @ApiProperty({ example: 20, description: 'Subjects of the shared exam in common.' })
  @IsInt()
  subjects!: number;
  @ApiProperty({ example: 20, description: 'Strong in the other person’s weak areas.' })
  @IsInt()
  weakAreas!: number;
  @ApiProperty({ example: 10, description: 'How close their timezones are.' })
  @IsInt()
  timezone!: number;
}

export class MatchingRatingsDto {
  @ApiProperty({ example: 85 }) @IsInt() excellent!: number;
  @ApiProperty({ example: 75 }) @IsInt() veryGood!: number;
  @ApiProperty({ example: 60 }) @IsInt() good!: number;
}

export class MatchingSettingsDto {
  @ApiProperty({
    type: MatchingWeightsDto,
    description:
      'Whole numbers adding up to 100: exam, availability, subjects, weakAreas and timezone. Defaults 25, 25, 20, 20 and 10. There is no `profession` weight (partners are found by exam only); sending one is refused. Rules saved with one before it was removed are read with it dropped and the other weights scaled back up to 100 (rules still at the old defaults read as the new defaults).',
  })
  @ValidateNested()
  @Type(() => MatchingWeightsDto)
  weights!: MatchingWeightsDto;

  @ApiProperty({
    type: MatchingRatingsDto,
    description: 'Lowest score for each rating; below Good is Fair.',
  })
  @ValidateNested()
  @Type(() => MatchingRatingsDto)
  ratings!: MatchingRatingsDto;

  @ApiProperty({
    example: 40,
    description:
      'Recommendations only: people scoring lower aren’t suggested (Home › Recommended partners and the partners suggested when onboarding finishes). Discover lists everyone sharing an exam whatever their score. Below Good.',
  })
  @IsInt()
  minimumScore!: number;

  @ApiProperty({ example: 2, minimum: 1, maximum: 6 }) @IsInt() nearTimezoneHours!: number;

  @ApiProperty({
    enum: SORT_OPTIONS,
    isArray: true,
    example: ['best', 'online', 'sessions', 'newest'],
  })
  @IsArray()
  @ArrayMaxSize(SORT_OPTIONS.length * 2)
  @IsString({ each: true })
  sortOptions!: SortOption[];

  @ApiProperty({ example: 6, minimum: 6, maximum: 24 }) @IsInt() pageSize!: number;
  @ApiProperty({ example: 5, minimum: 1, maximum: 60 }) @IsInt() onlineWindowMinutes!: number;
  @ApiProperty({ example: 7, minimum: 1, maximum: 30 }) @IsInt() requestExpiryDays!: number;
  @ApiProperty({ example: 300, minimum: 50, maximum: 1000 }) @IsInt() noteMaxLength!: number;
  @ApiProperty({ example: 5, minimum: 1, maximum: 100, description: 'Free plan.' })
  @IsInt()
  weeklyRequestLimit!: number;
  @ApiProperty({ enum: WEEKDAYS, example: 'monday', description: 'Resets at 00:00 UTC.' })
  @IsIn(WEEKDAYS)
  limitResetDay!: Weekday;
  @ApiProperty({ example: 30, minimum: 0, maximum: 90 }) @IsInt() reaskCooldownDays!: number;
}

/**
 * The rules as the dashboard sends them. `discoverDefaults` was removed: Discover now opens
 * with no filters for everyone. Older dashboards still send it, so it is accepted and ignored
 * rather than refused; it is never stored or returned.
 */
export class MatchingSettingsBodyDto extends MatchingSettingsDto {
  @ApiPropertyOptional({
    deprecated: true,
    type: Object,
    description:
      'Removed. Accepted from older dashboards and ignored: Discover starts with no filters.',
  })
  @IsOptional()
  @IsObject()
  discoverDefaults?: object;
}

export class MatchCheckDto {
  @ApiProperty({ example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  @IsUUID()
  firstUserId!: string;

  @ApiProperty({ example: '0193a0b4-7a2c-7d11-8e4f-1c2b3a4d5e6f' })
  @IsUUID()
  secondUserId!: string;

  @ApiPropertyOptional({
    type: MatchingSettingsBodyDto,
    description: 'Unsaved settings to preview; the saved ones when left out.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => MatchingSettingsBodyDto)
  settings?: MatchingSettingsBodyDto;
}

export class ActivityQueryDto {
  @ApiPropertyOptional({
    enum: ACTIVITY_PERIODS,
    default: '30d',
    description:
      'today: midnight UTC to now, by hour. 7d, 30d and 90d: whole UTC days ending today. custom: from and to, both included.',
  })
  @IsOptional()
  @IsIn(ACTIVITY_PERIODS)
  period?: ActivityPeriod;

  @ApiPropertyOptional({
    example: '2026-11-01',
    description: 'First day (UTC) when period is custom.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  from?: string;

  @ApiPropertyOptional({
    example: '2026-11-30',
    description: 'Last day (UTC) when period is custom; today at the latest. Up to 366 days.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  to?: string;
}

export class RequestsExportQueryDto {
  @ApiPropertyOptional({ enum: REQUEST_STATUSES })
  @IsOptional()
  @IsIn(REQUEST_STATUSES)
  status?: RequestStatus;

  @ApiPropertyOptional({ example: 'gb-final-frca' })
  @IsOptional()
  @Matches(/^[a-z0-9-]{1,80}$/)
  examId?: string;

  @ApiPropertyOptional({ example: 'Sarah', description: 'Sender or recipient name, in part.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(ADMIN_MATCHING_RULES.searchMaxLength)
  q?: string;
}

export class RequestsQueryDto extends RequestsExportQueryDto {
  @ApiPropertyOptional({ example: 1, default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    example: ADMIN_MATCHING_RULES.defaultPageSize,
    default: ADMIN_MATCHING_RULES.defaultPageSize,
    minimum: 1,
    maximum: ADMIN_MATCHING_RULES.maxPageSize,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(ADMIN_MATCHING_RULES.maxPageSize)
  pageSize?: number;
}
