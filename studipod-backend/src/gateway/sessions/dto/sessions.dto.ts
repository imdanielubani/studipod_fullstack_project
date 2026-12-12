import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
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
} from 'class-validator';
import {
  BOOKING_LIMITS,
  CANDIDATE_CANCEL_REASONS,
  SESSION_KINDS,
  SESSION_RULES,
  VISIBILITIES,
  type SessionKind,
  type Visibility,
} from '../../../modules/bookings/bookings.constants';

const ID = /^[a-z0-9-]{1,80}$/;
const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
const emptyToUndefined = ({ value }: TransformFnParams): unknown => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};
const toList = ({ value }: TransformFnParams): unknown => {
  if (Array.isArray(value)) return value.flatMap((item) => String(item).split(','));
  if (typeof value === 'string') return value.split(',').filter(Boolean);
  return value;
};

/** New session or Practise now. */
export class CreateSessionDto {
  @ApiProperty({ example: 'Pharmacology practice', maxLength: SESSION_RULES.titleMax })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(SESSION_RULES.titleMax)
  title!: string;

  @ApiProperty({ example: 'gb-final-frca', description: 'One of the candidate’s exams.' })
  @Matches(ID)
  examId!: string;

  @ApiProperty({ example: 'Pharmacology', maxLength: SESSION_RULES.subjectMax })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(SESSION_RULES.subjectMax)
  subject!: string;

  @ApiProperty({ enum: SESSION_KINDS, description: 'instant is Practise now.' })
  @IsIn(SESSION_KINDS)
  kind!: SessionKind;

  @ApiProperty({ enum: VISIBILITIES })
  @IsIn(VISIBILITIES)
  visibility!: Visibility;

  @ApiPropertyOptional({
    example: '2026-12-17T19:00:00.000Z',
    description:
      'Required for booked sessions; ignored for instant ones (they start on acceptance).',
  })
  @IsOptional()
  @IsDateString({ strict: true })
  startsAt?: string;

  @ApiProperty({ example: 60, description: 'A preset length, or custom within Booking settings.' })
  @IsInt()
  @Min(BOOKING_LIMITS.sessionLength.min)
  @Max(BOOKING_LIMITS.customLength.max)
  minutes!: number;

  @ApiProperty({
    type: [String],
    example: ['0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e'],
    description: 'Partners to invite. Exactly one for instant sessions.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(BOOKING_LIMITS.maxPeople.max)
  @IsUUID('all', { each: true })
  inviteeIds!: string[];

  @ApiPropertyOptional({
    maxLength: SESSION_RULES.messageMax,
    description: 'Private to the participants.',
  })
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(SESSION_RULES.messageMax)
  message?: string;
}

export class NewTimeDto {
  @ApiProperty({ example: '2026-12-18T19:00:00.000Z' })
  @IsDateString({ strict: true })
  startsAt!: string;
}

export class CancelSessionDto {
  @ApiProperty({ enum: CANDIDATE_CANCEL_REASONS, description: 'Shared with the others.' })
  @IsIn(CANDIDATE_CANCEL_REASONS)
  reason!: (typeof CANDIDATE_CANCEL_REASONS)[number];

  @ApiPropertyOptional({
    maxLength: SESSION_RULES.messageMax,
    description: 'Shared with the other participants only; administrators never see it.',
  })
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(SESSION_RULES.messageMax)
  message?: string;
}

export class NoShowDto {
  @ApiProperty({ example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e', description: 'Who didn’t join.' })
  @IsUUID('all')
  userId!: string;
}

export class DisputeDto {
  @ApiPropertyOptional({
    maxLength: SESSION_RULES.disputeMessageMax,
    description: 'For the StudiPod team, who review the dispute.',
  })
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(SESSION_RULES.disputeMessageMax)
  message?: string;
}

export class FreeTimesQueryDto {
  @ApiProperty({
    example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e',
    description: 'Partner ids, comma separated.',
  })
  @Transform(toList)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(BOOKING_LIMITS.maxPeople.max)
  @IsUUID('all', { each: true })
  with!: string[];

  @ApiPropertyOptional({ example: 60, default: 60 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(BOOKING_LIMITS.sessionLength.min)
  @Max(BOOKING_LIMITS.customLength.max)
  minutes?: number;

  @ApiPropertyOptional({ example: '2026-12-14T00:00:00.000Z', description: 'Now when left out.' })
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({ example: 14, default: SESSION_RULES.freeTimesDefaultDays })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(SESSION_RULES.freeTimesMaxDays)
  days?: number;
}
