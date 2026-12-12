import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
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
  @ApiProperty({ example: 'gb-final-frca', description: 'One of the candidate’s exams.' })
  @Matches(ID)
  examId!: string;

  @ApiPropertyOptional({ example: true, description: 'Only people free on the same exam days.' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  matchSchedule?: boolean;

  @ApiPropertyOptional({ enum: TIMEZONE_RANGES, default: 'any' })
  @IsOptional()
  @IsIn(TIMEZONE_RANGES)
  timezone?: TimezoneRange;

  @ApiPropertyOptional({
    example: 'bachelors,postgraduate',
    description: 'Education level ids, comma separated.',
    type: String,
  })
  @IsOptional()
  @Transform(toList)
  @ArrayMaxSize(20)
  @Matches(ID, { each: true })
  education?: string[];

  @ApiPropertyOptional({ example: 'en', description: 'A language they study in.' })
  @IsOptional()
  @Matches(/^[a-z]{2,3}$/)
  language?: string;

  @ApiPropertyOptional({ example: 'GB', description: 'Their home country (ISO code).' })
  @IsOptional()
  @Matches(/^[A-Z]{2}$/)
  country?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Only people from the candidate’s home country.',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  onlyMyCountry?: boolean;

  @ApiPropertyOptional({ example: 'physiology', description: 'Name, city or subject, in part.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(PARTNERS_RULES.searchMaxLength)
  q?: string;

  @ApiPropertyOptional({ enum: SORT_OPTIONS, default: 'best' })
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

export class SendRequestDto {
  @ApiProperty({ example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  @IsUUID()
  recipientId!: string;

  @ApiProperty({ example: 'gb-final-frca', description: 'The exam they’d practise for together.' })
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

  @ApiProperty({ example: false, description: 'Also block them.' })
  @IsBoolean()
  alsoBlock!: boolean;
}
