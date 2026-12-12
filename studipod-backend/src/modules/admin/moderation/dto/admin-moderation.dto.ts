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
  ValidateIf,
} from 'class-validator';
import {
  DECISION_KINDS,
  MODERATION_RULES as RULES,
  REPORT_REASONS,
  RESTRICT_DAYS,
  type DecisionKind,
  type ReportReason,
} from '../../../moderation/moderation.constants';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
const emptyToUndefined = ({ value }: TransformFnParams): unknown => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

const HANDLED_BY =
  /^(anyone|me|none|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export class PageQueryDto {
  @ApiPropertyOptional({ example: 'Sarah', maxLength: RULES.searchMaxLength })
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(RULES.searchMaxLength)
  q?: string;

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

export class CasesQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ['all', 'users', 'messages'], default: 'all' })
  @IsOptional()
  @IsIn(['all', 'users', 'messages'])
  tab?: 'all' | 'users' | 'messages';

  @ApiPropertyOptional({
    example: 'anyone',
    description: '"anyone", "me", "none" (not assigned) or an administrator id.',
  })
  @IsOptional()
  @Matches(HANDLED_BY)
  handledBy?: string;

  @ApiPropertyOptional({ enum: ['open', 'closed'], default: 'open' })
  @IsOptional()
  @IsIn(['open', 'closed'])
  status?: 'open' | 'closed';
}

export class AssignDto {
  @ApiProperty({ example: ID, description: 'An active administrator with moderation.manage.' })
  @IsUUID()
  administratorId!: string;
}

export class EscalateDto {
  @ApiProperty({
    example: 'Third report this month and he says it was a joke. Needs a second opinion.',
    minLength: RULES.noteMin,
    maxLength: RULES.reasonMax,
  })
  @Transform(trim)
  @IsString()
  @MinLength(RULES.noteMin)
  @MaxLength(RULES.reasonMax)
  reason!: string;
}

export class SendBackDto {
  @ApiProperty({
    example: 'A warning is enough here. Restrict if it happens again.',
    minLength: RULES.noteMin,
    maxLength: RULES.reasonMax,
  })
  @Transform(trim)
  @IsString()
  @MinLength(RULES.noteMin)
  @MaxLength(RULES.reasonMax)
  advice!: string;
}

export class DecisionDto {
  @ApiProperty({ enum: DECISION_KINDS, example: 'restrict' })
  @IsIn(DECISION_KINDS)
  kind!: DecisionKind;

  @ApiProperty({ enum: REPORT_REASONS, example: 'harassment' })
  @IsIn(REPORT_REASONS)
  reasonCategory!: ReportReason;

  @ApiProperty({
    example: 'Repeated unwanted messages after being asked to stop.',
    minLength: RULES.noteMin,
    maxLength: RULES.noteMax,
    description: 'For the team only. The person never sees it.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(RULES.noteMin)
  @MaxLength(RULES.noteMax)
  note!: string;

  @ApiPropertyOptional({
    enum: RESTRICT_DAYS,
    example: 7,
    description: 'Restrict only: how many days messaging is paused.',
  })
  @ValidateIf((body: DecisionDto) => body.kind === 'restrict' || body.days !== undefined)
  @Type(() => Number)
  @IsIn(RESTRICT_DAYS)
  days?: number;
}

export class CodeDto {
  @ApiProperty({ example: '502719', description: 'The 6-digit code from the email.' })
  @Matches(/^\d{6}$/)
  code!: string;
}

export class MessageAccessDto {
  @ApiProperty({
    example: 'Checking the harassment report before deciding.',
    minLength: RULES.noteMin,
    maxLength: RULES.reasonMax,
    description: 'Written to the audit log and emailed to the other Super Admins.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(RULES.noteMin)
  @MaxLength(RULES.reasonMax)
  reason!: string;
}

export class BlocksQueryDto extends PageQueryDto {
  @ApiPropertyOptional({
    enum: ['several', 'all'],
    default: 'several',
    description: '"several": people blocked by 3 or more. "all": every block.',
  })
  @IsOptional()
  @IsIn(['several', 'all'])
  tab?: 'several' | 'all';
}

export class AdminReportDto {
  @ApiProperty({ example: ID })
  @IsUUID()
  userId!: string;

  @ApiProperty({ enum: REPORT_REASONS, example: 'harassment' })
  @IsIn(REPORT_REASONS)
  reasonCategory!: ReportReason;

  @ApiProperty({
    example: 'Blocked by 5 people this week, all after the first message.',
    minLength: RULES.noteMin,
    maxLength: RULES.reasonMax,
  })
  @Transform(trim)
  @IsString()
  @MinLength(RULES.noteMin)
  @MaxLength(RULES.reasonMax)
  details!: string;
}

export class DecisionsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: DECISION_KINDS })
  @IsOptional()
  @IsIn(DECISION_KINDS)
  kind?: DecisionKind;
}

export class AppealsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ['waiting', 'answered', 'all'], default: 'all' })
  @IsOptional()
  @IsIn(['waiting', 'answered', 'all'])
  status?: 'waiting' | 'answered' | 'all';
}

export class AnswerAppealDto {
  @ApiProperty({ enum: ['keep', 'change'], example: 'keep' })
  @IsIn(['keep', 'change'])
  outcome!: 'keep' | 'change';

  @ApiProperty({
    example: 'The messages broke the rules. The decision stays.',
    minLength: RULES.noteMin,
    maxLength: RULES.noteMax,
  })
  @Transform(trim)
  @IsString()
  @MinLength(RULES.noteMin)
  @MaxLength(RULES.noteMax)
  note!: string;
}
