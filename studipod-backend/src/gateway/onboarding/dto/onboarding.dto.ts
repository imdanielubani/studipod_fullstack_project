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
  Max,
  MaxLength,
  Min,
  MinLength,
  Validate,
  ValidateNested,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';
import { cleanAbout, looksLikeHtml } from '../onboarding-about';
import { ONBOARDING_RULES as RULES } from '../onboarding.constants';

// Answers for each onboarding step (webapp src/features/onboarding/api/contract.ts).
// Shapes are checked here; catalogue IDs are checked by OnboardingService.

const COUNTRY_CODE = /^[A-Z]{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Half-hour steps, as the time picker offers. */
const TIME = /^([01]\d|2[0-3]):(00|30)$/;

const trimEach = ({ value }: TransformFnParams): unknown =>
  Array.isArray(value)
    ? value.map((item: unknown) => (typeof item === 'string' ? item.trim() : item))
    : value;
const upperEach = ({ value }: TransformFnParams): unknown =>
  Array.isArray(value)
    ? value.map((item: unknown) => (typeof item === 'string' ? item.trim().toUpperCase() : item))
    : value;
const upper = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

/** Plain text: no HTML tag or entity (issue `plainText`). */
@ValidatorConstraint({ name: 'plainText', async: false })
export class PlainTextConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value !== 'string' || !looksLikeHtml(value);
  }

  defaultMessage(): string {
    return '$property must be plain text, without HTML.';
  }
}

export class CandidateLocationAnswerDto {
  @ApiProperty({ example: ['GB'], description: 'ISO 3166-1 alpha-2 codes, 1 to 5.' })
  @Transform(upperEach)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(RULES.maxCountries)
  @Matches(COUNTRY_CODE, { each: true })
  countries!: string[];

  @ApiProperty({ example: 'GB', description: 'Where the candidate lives; one of `countries`.' })
  @Transform(upper)
  @Matches(COUNTRY_CODE)
  homeCountry!: string;

  @ApiProperty({ example: 'london', description: 'A region id from the home country’s list.' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  regionId!: string;

  @ApiProperty({ example: 'Europe/London', description: 'One of the region’s time zones.' })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  timezone!: string;
}

export class CandidateProfessionAnswerDto {
  @ApiPropertyOptional({ example: 'medical-doctor', nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  professionId!: string | null;

  @ApiPropertyOptional({ example: 'postgraduate', nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  educationLevelId!: string | null;

  @ApiPropertyOptional({
    example: 'Medical doctor in London. Happy to be the examiner.',
    nullable: true,
    type: String,
    maxLength: RULES.maxAboutLength,
    description:
      'Settings › Profile "About you", shown on the candidate’s Find partners profile. Plain text: trimmed, line breaks kept (at most one blank line), control characters removed; HTML tags and entities are refused. Up to 300 characters. Null or empty clears it; left out (as the onboarding step does), the saved text stays.',
  })
  @IsOptional()
  @Transform(({ value }: TransformFnParams): unknown =>
    typeof value === 'string' ? cleanAbout(value) : value,
  )
  @IsString()
  @MaxLength(RULES.maxAboutLength)
  @Validate(PlainTextConstraint)
  about?: string | null;
}

export class CandidateExamChoiceDto {
  @ApiProperty({ example: 'gb-final-frca' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  examId!: string;

  @ApiPropertyOptional({
    example: '2027-09',
    nullable: true,
    type: String,
    pattern: '^[0-9]{4}-[0-9]{2}$',
  })
  @IsOptional()
  @Matches(MONTH)
  month!: string | null;
}

export class CandidateExamAnswerDto {
  @ApiProperty({
    type: [CandidateExamChoiceDto],
    description: `One exam (at most ${RULES.maxExams}): the main one. More are added in My exams. Exams saved after the first (older accounts, or added in My exams) are kept. Empty only with \`requestedExams\`.`,
  })
  @IsArray()
  @ArrayMaxSize(RULES.maxExams)
  @ValidateNested({ each: true })
  @Type(() => CandidateExamChoiceDto)
  exams!: CandidateExamChoiceDto[];

  @ApiPropertyOptional({
    example: ['MRCEM Primary'],
    description: 'Exams requested with "Request an exam".',
  })
  @IsOptional()
  @Transform(trimEach)
  @IsArray()
  @ArrayMaxSize(RULES.maxRequestedExams)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(120, { each: true })
  requestedExams?: string[];
}

export class CandidateSubjectsAnswerDto {
  @ApiProperty({
    example: ['Pharmacology', 'Physiology'],
    description: 'Free text, up to 30, 60 characters each.',
  })
  @Transform(trimEach)
  @IsArray()
  @ArrayMaxSize(RULES.maxListItems)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(RULES.maxChipLength, { each: true })
  subjects!: string[];

  @ApiProperty({
    example: ['Pharmacology'],
    description: 'The hardest areas; independent of `subjects`.',
  })
  @Transform(trimEach)
  @IsArray()
  @ArrayMaxSize(RULES.maxListItems)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(RULES.maxChipLength, { each: true })
  weakAreas!: string[];
}

export class CandidateStudyStyleAnswerDto {
  @ApiProperty({
    example: ['en', 'yo'],
    description: 'Language codes, 1 to 5; the first is the main one.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(RULES.maxLanguages)
  @IsString({ each: true })
  @MaxLength(8, { each: true })
  languages!: string[];

  @ApiProperty({
    example: 60,
    minimum: RULES.minSessionMinutes,
    maximum: RULES.maxSessionMinutes,
    description: 'Whole minutes: 30, 45, 60 or 90, or a custom length from 5 to 180.',
  })
  @IsInt()
  @Min(RULES.minSessionMinutes)
  @Max(RULES.maxSessionMinutes)
  sessionMinutes!: number;

  @ApiProperty({ example: 'similar', enum: RULES.partnerLevels })
  @IsIn(RULES.partnerLevels)
  partnerLevel!: 'similar' | 'any';
}

export class CandidateExamDayDto {
  @ApiProperty({ example: '2027-09-15', format: 'date' })
  @Matches(DATE)
  date!: string;

  @ApiProperty({ example: 'evening', enum: RULES.daySlots })
  @IsIn(RULES.daySlots)
  slot!: 'morning' | 'afternoon' | 'evening';

  @ApiProperty({ example: '18:00', description: 'Half-hour steps, inside the part of the day.' })
  @Matches(TIME)
  start!: string;

  @ApiProperty({ example: '21:00' })
  @Matches(TIME)
  end!: string;
}

export class CandidateExamDaysAnswerDto {
  @ApiProperty({ type: [CandidateExamDayDto], description: 'Up to 60 days; saved sorted by date.' })
  @IsArray()
  @ArrayMaxSize(RULES.maxExamDays)
  @ValidateNested({ each: true })
  @Type(() => CandidateExamDayDto)
  days!: CandidateExamDayDto[];
}

export class CandidateVisibilityAnswerDto {
  @ApiProperty({ example: 'same-exam', enum: RULES.visibility })
  @IsIn(RULES.visibility)
  visibility!: 'same-exam' | 'everyone' | 'invite-only';

  @ApiProperty({ example: true })
  @IsBoolean()
  showProfession!: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  showEducationLevel!: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  showExamDate!: boolean;

  @ApiPropertyOptional({
    example: true,
    description:
      'Settings › Privacy: "When you’re usually free" (the study days) on the profile. Left out: the saved choice stays (true when never saved).',
  })
  @IsOptional()
  @IsBoolean()
  showAvailability?: boolean;

  @ApiPropertyOptional({
    example: true,
    description:
      'Settings › Privacy: "Use my activity to improve matching". Left out: the saved choice stays (true when never saved).',
  })
  @IsOptional()
  @IsBoolean()
  useActivity?: boolean;
}

export class CandidateProfessionRequestDto {
  @ApiProperty({ example: 'Radiographer', maxLength: 120 })
  @Transform(({ value }: TransformFnParams): unknown =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;
}

export class CandidateExamRequestDto {
  @ApiProperty({ example: 'GB' })
  @Transform(upper)
  @Matches(COUNTRY_CODE)
  country!: string;

  @ApiProperty({ example: 'MRCEM Primary', maxLength: 120 })
  @Transform(({ value }: TransformFnParams): unknown =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({
    example: 'Royal College of Emergency Medicine',
    maxLength: 500,
    default: '',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  details?: string;

  @ApiPropertyOptional({
    example: 'health',
    maxLength: 60,
    description:
      'The category (a profession category id) it was asked under. Left out: the category of the candidate’s profession. An unknown id is ignored.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;
}
