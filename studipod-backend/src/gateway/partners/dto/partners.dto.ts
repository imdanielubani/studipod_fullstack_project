import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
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
  TIMEZONE_RANGES,
  type SortOption,
  type TimezoneRange,
} from '../../../modules/matching/matching.constants';
import {
  BLOCK_SOURCES,
  PARTNERS_RULES,
  REPORT_REASONS,
  type BlockSource,
  type ReportReason,
} from '../partners.constants';
import { DAY_SLOTS, MAX_SUGGESTED_TIMES, type DaySlot } from '../partner-times';

const ID = /^[a-z0-9-]{1,80}$/;
const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
const toBoolean = ({ value }: TransformFnParams): unknown => {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return value;
};
const toList = ({ value }: TransformFnParams): unknown => {
  if (Array.isArray(value)) return value.flatMap((item) => String(item).split(','));
  if (typeof value === 'string') return value.split(',').filter(Boolean);
  return value;
};

/** Discover's filters, search, order and page. */
export class DiscoverQueryDto {
  @ApiPropertyOptional({
    example: 'gb-final-frca',
    description:
      'One of the candidate’s exams: people preparing for it first, then people preparing for an exam in the same category (Exam directory) who chose “Everyone on StudiPod” (`matchKind` category on the card). Leave it out for “All my exams” (where the webapp starts): everyone preparing for any of the candidate’s exams or a related one, each person once on their best match (a shared exam before a related one; `examId`, `theirExamId` and `matchKind` on the card say which). Shared-exam people come before related-exam people in every order.',
  })
  @IsOptional()
  @Matches(ID)
  examId?: string;

  @ApiPropertyOptional({
    example: true,
    description:
      'Match my schedule: only people who share at least one exam day and part of the day with the candidate. People who picked none are left out. Ignored when the candidate picked none (`viewer.hasSchedule` in the overview is false).',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  matchSchedule?: boolean;

  @ApiPropertyOptional({
    enum: TIMEZONE_RANGES,
    default: 'any',
    description:
      '`same`: the same UTC offset now; `near`: within `rules.nearTimezoneHours`. People without a timezone are left out of both. Ignored when the candidate has no timezone (`viewer.hasTimezone` in the overview is false).',
  })
  @IsOptional()
  @IsIn(TIMEZONE_RANGES)
  timezone?: TimezoneRange;

  @ApiPropertyOptional({
    deprecated: true,
    example: 'bachelors,postgraduate',
    description:
      'Removed. Partners are found by exam only, so Discover no longer filters by education level (or profession). Older webapps that still send it are accepted and it is ignored: it never hides anyone.',
    type: String,
  })
  @IsOptional()
  @Transform(toList)
  @ArrayMaxSize(20)
  @Matches(ID, { each: true })
  education?: string[];

  @ApiPropertyOptional({
    example: 'en',
    description:
      'A language they study in. `facets.languages` lists the ones on this exam (or on all of the candidate’s exams).',
  })
  @IsOptional()
  @Matches(/^[a-z]{2,3}$/)
  language?: string;

  @ApiPropertyOptional({
    example: 'GB',
    description:
      'Their home country (ISO code); the candidate’s own for “My country”. Wins over `onlyMyCountry` when both are sent. `facets.countries` lists the ones on this exam (or on all of the candidate’s exams).',
  })
  @IsOptional()
  @Matches(/^[A-Z]{2}$/)
  country?: string;

  @ApiPropertyOptional({
    example: true,
    description:
      'Only people from the candidate’s home country. Kept for older clients: the webapp sends `country` instead. Ignored when `country` is set or the candidate has no home country.',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  onlyMyCountry?: boolean;

  @ApiPropertyOptional({
    example: true,
    default: false,
    description:
      'Suggestions (Home › Recommended partners): people at or above the minimum score in Matching › Configuration come first, then everyone else, so a short page is filled with the best of the rest when few reach the minimum. Within each part, people sharing an exam come before people on a related exam (same category), each in the order asked for. Also leaves out people who sent the candidate a request (they wait in Requests). Without it Discover lists everyone who shares an exam (or a category) with the candidate, whatever their score, shared exams first, in the order asked for.',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  recommended?: boolean;

  @ApiPropertyOptional({ example: 'physiology', description: 'Name, city or subject, in part.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(PARTNERS_RULES.searchMaxLength)
  q?: string;

  @ApiPropertyOptional({
    enum: SORT_OPTIONS,
    default: 'best',
    description:
      '`best`: match score. `online`: online first (people who hide their online status, or everyone when the candidate hides theirs, count as offline). `sessions`: most study sessions completed. `newest`: newest members. Ties: best match, then id. An order not allowed in Matching › Configuration falls back to `best`.',
  })
  @IsOptional()
  @IsIn(SORT_OPTIONS)
  sort?: SortOption;

  @ApiPropertyOptional({ example: 0, default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;

  @ApiPropertyOptional({
    example: 6,
    description: 'Cards to return; the page size from Matching › Configuration when left out.',
    minimum: 1,
    maximum: PARTNERS_RULES.maxPageSize,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PARTNERS_RULES.maxPageSize)
  limit?: number;
}

/** One of the sender's study times (Availability), exactly as saved there. */
export class SuggestedTimeDto {
  @ApiProperty({ example: '2027-09-14', description: 'The date, in the sender’s time zone.' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  @ApiProperty({ enum: DAY_SLOTS, example: 'evening' })
  @IsIn(DAY_SLOTS)
  slot!: DaySlot;

  @ApiProperty({ example: '18:00', description: 'Start, 24-hour HH:mm in the sender’s time zone.' })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  start!: string;

  @ApiProperty({ example: '21:00', description: 'End, after the start.' })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  end!: string;
}

export class SendRequestDto {
  @ApiProperty({ example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  @IsUUID()
  recipientId!: string;

  @ApiProperty({
    example: 'gb-final-frca',
    description:
      'One of the sender’s exams, as `examId` on the card: the recipient prepares for it, or for an exam in the same category and chose “Everyone on StudiPod”. Otherwise PARTNER_NOT_FOUND.',
  })
  @Matches(ID)
  examId!: string;

  @ApiPropertyOptional({
    example:
      'Hi Sarah, I’m preparing for the Final FRCA in September. Would you like to practise together?',
    description: 'Up to the note length in Matching › Configuration (300 by default).',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(PARTNERS_RULES.noteColumnMax)
  note?: string;

  @ApiPropertyOptional({
    type: [SuggestedTimeDto],
    maxItems: MAX_SUGGESTED_TIMES,
    example: [{ date: '2027-09-14', slot: 'evening', start: '18:00', end: '21:00' }],
    description:
      'Up to 3 times the sender is free to study, each one of their study times (Availability) still ahead, as `GET /v1/partners/candidates/{id}/times` lists them. Optional: leave it out (older webapps) or send an empty list for none. A time that isn’t one of theirs, or has passed, is refused (VALIDATION_FAILED, `suggestedTimes` `not_available`).',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_SUGGESTED_TIMES)
  @ValidateNested({ each: true })
  @Type(() => SuggestedTimeDto)
  suggestedTimes?: SuggestedTimeDto[];
}

export class BlockDto {
  @ApiProperty({ example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  @IsUUID()
  userId!: string;

  @ApiProperty({
    enum: BLOCK_SOURCES,
    example: 'partners',
    description: 'Where they blocked from.',
  })
  @IsIn(BLOCK_SOURCES)
  source!: BlockSource;
}

export class ReportDto {
  @ApiProperty({ example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  @IsUUID()
  userId!: string;

  @ApiProperty({ enum: REPORT_REASONS, example: 'no-show' })
  @IsIn(REPORT_REASONS)
  reason!: ReportReason;

  @ApiPropertyOptional({ example: 'Booked three sessions in November and didn’t join any.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(PARTNERS_RULES.reportDetailsMax)
  details?: string;

  @ApiProperty({
    example: false,
    description:
      'Also block them. The block joins the report’s case in Moderation, so the team gets one alert.',
  })
  @IsBoolean()
  alsoBlock!: boolean;
}
