import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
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
  ValidateNested,
} from 'class-validator';
import { BookingSettingsDto } from '../../../bookings/booking-settings.dto';
import {
  SESSION_KINDS,
  SESSION_STATUSES,
  VISIBILITIES,
  type SessionKind,
  type SessionStatus,
  type Visibility,
} from '../../../bookings/bookings.constants';
import {
  ADMIN_BOOKINGS_RULES as RULES,
  DISPUTE_FILTERS,
  DISPUTE_OUTCOMES,
  SESSION_TABS,
  type DisputeFilter,
  type DisputeOutcome,
  type SessionTab,
} from '../admin-bookings.constants';

export { ActivityQueryDto as BookingsSummaryQueryDto } from '../../matching/dto/admin-matching.dto';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[a-z0-9-]{1,80}$/;
const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

class PageQueryDto {
  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 20, default: RULES.defaultPageSize, maximum: RULES.maxPageSize })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPageSize)
  pageSize?: number;
}

export class SessionsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({
    enum: SESSION_TABS,
    description:
      'upcoming: confirmed, not started. requests: proposed. inProgress: confirmed and under way. history: over. Every session when left out.',
  })
  @IsOptional()
  @IsIn(SESSION_TABS)
  tab?: SessionTab;

  @ApiPropertyOptional({ enum: SESSION_STATUSES })
  @IsOptional()
  @IsIn(SESSION_STATUSES)
  status?: SessionStatus;

  @ApiPropertyOptional({ enum: VISIBILITIES })
  @IsOptional()
  @IsIn(VISIBILITIES)
  visibility?: Visibility;

  @ApiPropertyOptional({ enum: SESSION_KINDS })
  @IsOptional()
  @IsIn(SESSION_KINDS)
  kind?: SessionKind;

  @ApiPropertyOptional({ example: 'gb-final-frca' })
  @IsOptional()
  @Matches(ID)
  examId?: string;

  @ApiPropertyOptional({ example: 'Pharmacology', description: 'Exact subject, any case.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  subject?: string;

  @ApiPropertyOptional({ example: 60 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(600)
  minutes?: number;

  @ApiPropertyOptional({
    example: '2026-12-01',
    description: 'Starting on or after this day (UTC).',
  })
  @IsOptional()
  @Matches(DATE)
  from?: string;

  @ApiPropertyOptional({
    example: '2026-12-31',
    description: 'Starting on or before this day (UTC).',
  })
  @IsOptional()
  @Matches(DATE)
  to?: string;

  @ApiPropertyOptional({ example: 'sarah', description: 'A participant’s name or email.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.searchMaxLength)
  q?: string;
}

export class AdminNoteDto {
  @ApiProperty({ example: 'Both candidates asked us to cancel.', maxLength: RULES.noteMax })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.noteMax)
  note!: string;
}

export class DisputesQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: DISPUTE_FILTERS, default: 'open' })
  @IsOptional()
  @IsIn(DISPUTE_FILTERS)
  status?: DisputeFilter;
}

export class ReliabilityQueryDto extends PageQueryDto {}

export class ResolveDisputeDto extends AdminNoteDto {
  @ApiProperty({ enum: DISPUTE_OUTCOMES, description: 'reversed also reverses the no-show.' })
  @IsIn(DISPUTE_OUTCOMES)
  outcome!: DisputeOutcome;
}

export class RestrictionDto extends AdminNoteDto {
  @ApiProperty({ example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  @IsUUID('all')
  userId!: string;

  @ApiProperty({ example: 14, minimum: 1, maximum: RULES.maxRestrictionDays })
  @IsInt()
  @Min(1)
  @Max(RULES.maxRestrictionDays)
  days!: number;
}

export class SaveBookingSettingsDto {
  @ApiProperty({ type: BookingSettingsDto, description: 'Every rule.' })
  @ValidateNested()
  @Type(() => BookingSettingsDto)
  settings!: BookingSettingsDto;
}
