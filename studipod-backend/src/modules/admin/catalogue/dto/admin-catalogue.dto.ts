import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  ArrayUnique,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { DECLINE_REASONS } from '../admin-catalogue.constants';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;
const upper = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;
const lower = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;
const COUNTRY = /^[A-Z]{2}$/;

class Named {
  @ApiProperty({ example: 'MRCEM Primary', maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;
}

const trimEach = ({ value }: TransformFnParams): unknown =>
  Array.isArray(value)
    ? value.map((item: unknown) =>
        typeof item === 'string' ? item.trim().replace(/\s+/g, ' ') : item,
      )
    : value;
const trimText = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** Exam directory limits (webapp Exam directory and the admin exam form). */
export const EXAM_DETAIL_LIMITS = {
  organisation: 120,
  summary: 160,
  about: 1000,
  covers: 12,
  cover: 80,
} as const;

/** What candidates see about an exam in the Exam directory. All optional. */
class ExamDetailsDto {
  @ApiPropertyOptional({
    example: 'health',
    nullable: true,
    type: String,
    description: 'The category (a profession group id). Null: none.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  groupId?: string | null;

  @ApiPropertyOptional({
    example: 'Royal College of Anaesthetists',
    maxLength: EXAM_DETAIL_LIMITS.organisation,
    description: 'The body that runs it. Empty: not shown.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(EXAM_DETAIL_LIMITS.organisation)
  organisation?: string;

  @ApiPropertyOptional({
    example: 'The final anaesthesia exam: written papers and structured oral exams.',
    maxLength: EXAM_DETAIL_LIMITS.summary,
    description: 'One line on the directory card.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(EXAM_DETAIL_LIMITS.summary)
  summary?: string;

  @ApiPropertyOptional({
    example: 'The Final FRCA is the last Royal College of Anaesthetists exam…',
    maxLength: EXAM_DETAIL_LIMITS.about,
    description: 'The About section of the exam’s page.',
  })
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(EXAM_DETAIL_LIMITS.about)
  about?: string;

  @ApiPropertyOptional({
    example: ['Clinical anaesthesia', 'Pharmacology'],
    description: `What it covers: up to ${EXAM_DETAIL_LIMITS.covers}, ${EXAM_DETAIL_LIMITS.cover} characters each, in order.`,
  })
  @IsOptional()
  @Transform(trimEach)
  @IsArray()
  @ArrayMaxSize(EXAM_DETAIL_LIMITS.covers)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(EXAM_DETAIL_LIMITS.cover, { each: true })
  covers?: string[];

  @ApiPropertyOptional({
    example: [3, 9],
    description:
      'Months it is usually sat (1-12, each once). All twelve: all year. Empty: not stated.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(12, { each: true })
  usualMonths?: number[];
}

export class AdminCreateExamDto extends ExamDetailsDto {
  @ApiProperty({ example: 'MRCEM Primary', maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'GB', description: 'ISO 3166-1 alpha-2 country the exam belongs to.' })
  @Transform(upper)
  @Matches(COUNTRY)
  countryCode!: string;

  @ApiPropertyOptional({ example: true, default: true, description: 'False adds it hidden.' })
  @IsOptional()
  @IsBoolean()
  live?: boolean;
}

export class AdminUpdateExamDto extends ExamDetailsDto {
  @ApiPropertyOptional({ example: 'Final FRCA', maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ example: 'GB' })
  @IsOptional()
  @Transform(upper)
  @Matches(COUNTRY)
  countryCode?: string;
}

export class AdminCreateProfessionDto extends Named {
  @ApiProperty({ example: 'health' })
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  groupId!: string;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'Show in the first list on onboarding step 3.',
  })
  @IsOptional()
  @IsBoolean()
  popular?: boolean;
}

export class AdminUpdateProfessionDto {
  @ApiPropertyOptional({ example: 'Dentist', maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ example: 'health' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  groupId?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  popular?: boolean;
}

export class AdminCreateLevelDto extends Named {
  @ApiProperty({ example: 'Foundation degree', maxLength: 80, description: 'Shown in summaries.' })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  shortName!: string;

  @ApiPropertyOptional({
    example: 'HND, associate degree',
    maxLength: 120,
    nullable: true,
    type: String,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  hint?: string | null;
}

export class AdminUpdateLevelDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;
  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  shortName?: string;
  @ApiPropertyOptional({
    maxLength: 120,
    nullable: true,
    type: String,
    description: 'Empty removes the hint.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  hint?: string | null;
}

export class AdminReorderLevelsDto {
  @ApiProperty({
    example: ['secondary', 'a-level', 'diploma'],
    description: 'Every level id, in the new order.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsString({ each: true })
  ids!: string[];
}

export class AdminGroupDto extends Named {}

export class AdminCreateLanguageDto extends Named {
  @ApiProperty({ example: 'tl', description: 'ISO 639-1 code (2 letters) or a 3-letter code.' })
  @Transform(lower)
  @Matches(/^[a-z]{2,3}$/)
  code!: string;
}

export class AdminUpdateLanguageDto extends Named {}

export class AdminTimezoneDto {
  @ApiProperty({ example: 'America/New_York', description: 'IANA time zone.' })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  id!: string;

  @ApiPropertyOptional({
    example: 'Eastern time',
    maxLength: 60,
    description: 'Shown when a region has several. Defaults to the region name.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  name?: string;
}

export class AdminCreateRegionDto extends Named {
  @ApiProperty({
    type: [AdminTimezoneDto],
    description: '1 to 4 time zones. More than one: candidates pick theirs.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => AdminTimezoneDto)
  timezones!: AdminTimezoneDto[];
}

export class AdminUpdateRegionDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;
  @ApiPropertyOptional({ type: [AdminTimezoneDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => AdminTimezoneDto)
  timezones?: AdminTimezoneDto[];
}

class Notify {
  @ApiPropertyOptional({
    example: true,
    default: true,
    description: 'Email the candidates who asked.',
  })
  @IsOptional()
  @IsBoolean()
  notify?: boolean;
}

export class AdminAddFromRequestDto extends Notify {
  @ApiProperty({
    example: 'MRCEM Primary',
    description: 'The name to add (fix the spelling here).',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({
    example: 'GB',
    description: 'Exams: the country. Defaults to the requested one.',
  })
  @IsOptional()
  @Transform(upper)
  @Matches(COUNTRY)
  countryCode?: string;

  @ApiPropertyOptional({
    example: 'health',
    nullable: true,
    type: String,
    description:
      'Professions: the group (required). Exams: the category; left out, the one it was asked under; null, none.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  groupId?: string | null;
}

export class AdminMatchRequestDto extends Notify {
  @ApiProperty({ example: 'nurse-midwife', description: 'The existing exam or profession id.' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  itemId!: string;
}

export class AdminDeclineRequestDto extends Notify {
  @ApiProperty({ enum: DECLINE_REASONS, example: 'not-supported' })
  @IsIn(DECLINE_REASONS)
  reason!: (typeof DECLINE_REASONS)[number];

  @ApiPropertyOptional({
    maxLength: 500,
    example: 'StudiPod focuses on professional licensing exams for now.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  message?: string;
}

export class AdminRequestsQueryDto {
  @ApiPropertyOptional({
    enum: ['waiting', 'added', 'declined'],
    default: 'waiting',
    description: '`added` includes matched requests.',
  })
  @IsOptional()
  @IsIn(['waiting', 'added', 'declined'])
  status?: 'waiting' | 'added' | 'declined';
}
