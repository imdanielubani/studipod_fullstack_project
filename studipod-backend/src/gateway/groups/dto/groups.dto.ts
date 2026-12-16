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
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  ASSIGNABLE_ROLES,
  GROUP_RULES,
  GROUP_VISIBILITIES,
  type AssignableRole,
  type GroupVisibility,
} from '../../../modules/groups/groups.constants';
import {
  MESSAGE_REPORT_REASONS,
  type MessageReportReason,
} from '../../../modules/moderation/moderation.constants';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const EXAM_ID = /^[a-z0-9-]{1,120}$/;
const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
const emptyToUndefined = ({ value }: TransformFnParams): unknown => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};
const toBoolean = ({ value }: TransformFnParams): unknown => {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return value;
};

export class DiscoverGroupsQueryDto {
  @ApiPropertyOptional({
    example: 'gb-final-frca',
    description: 'One exam. Without it: every exam in the candidate’s My exams.',
  })
  @IsOptional()
  @Matches(EXAM_ID)
  examId?: string;

  @ApiPropertyOptional({ example: 1, default: 1, minimum: 1, maximum: GROUP_RULES.maxPage })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(GROUP_RULES.maxPage)
  page?: number;

  @ApiPropertyOptional({
    example: true,
    default: false,
    description:
      'Also list the active groups for those exams the candidate is already in, invite-only ones included, before the others (each biggest first), with `myRole` and `conversationId` set (Home › Study groups). Without it Discover lists only open groups they aren’t in.',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  includeJoined?: boolean;
}

export class CreateGroupDto {
  @ApiProperty({
    example: 'Final FRCA, Sep 2027',
    minLength: GROUP_RULES.nameMin,
    maxLength: GROUP_RULES.nameMax,
  })
  @Transform(trim)
  @IsString()
  @MinLength(GROUP_RULES.nameMin)
  @MaxLength(GROUP_RULES.nameMax)
  name!: string;

  @ApiPropertyOptional({
    example: 'Weekly mocks, shared notes and moral support.',
    maxLength: GROUP_RULES.descriptionMax,
    description: '"About". Empty is the same as none.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(GROUP_RULES.descriptionMax)
  description?: string;

  @ApiPropertyOptional({
    example: 'gb-final-frca',
    description:
      'The exam it prepares for (an Exam directory id). Required for open groups: Discover lists them by exam.',
  })
  @IsOptional()
  @Matches(EXAM_ID)
  examId?: string;

  @ApiProperty({
    enum: GROUP_VISIBILITIES,
    example: 'open',
    description:
      '`open`: shown in Discover for its exam, anyone verified can join. `inviteOnly`: by invitation only.',
  })
  @IsIn(GROUP_VISIBILITIES)
  visibility!: GroupVisibility;
}

/** Send any of them. */
export class UpdateGroupDto {
  @ApiPropertyOptional({
    example: 'Final FRCA, Sep 2027',
    minLength: GROUP_RULES.nameMin,
    maxLength: GROUP_RULES.nameMax,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(GROUP_RULES.nameMin)
  @MaxLength(GROUP_RULES.nameMax)
  name?: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: GROUP_RULES.descriptionMax,
    description: 'Null or empty clears it.',
  })
  @IsOptional()
  @ValidateIf((_o, value) => value !== null)
  @Transform(trim)
  @IsString()
  @MaxLength(GROUP_RULES.descriptionMax)
  description?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'gb-final-frca',
    description: 'Null clears it (not allowed while the group is open).',
  })
  @IsOptional()
  @ValidateIf((_o, value) => value !== null)
  @Matches(EXAM_ID)
  examId?: string | null;

  @ApiPropertyOptional({ enum: GROUP_VISIBILITIES })
  @IsOptional()
  @IsIn(GROUP_VISIBILITIES)
  visibility?: GroupVisibility;
}

export class InviteToGroupDto {
  @ApiProperty({
    type: [String],
    example: [ID],
    description: `Partners to invite, 1 to ${GROUP_RULES.maxInvitesPerRequest}.`,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(GROUP_RULES.maxInvitesPerRequest)
  @IsUUID('all', { each: true })
  userIds!: string[];
}

export class ChangeRoleDto {
  @ApiProperty({ enum: ASSIGNABLE_ROLES, example: 'moderator' })
  @IsIn(ASSIGNABLE_ROLES)
  role!: AssignableRole;
}

export class TransferGroupDto {
  @ApiProperty({ example: ID, description: 'A member of the group: the new owner.' })
  @IsUUID('all')
  userId!: string;
}

export class ReportGroupDto {
  @ApiProperty({ enum: MESSAGE_REPORT_REASONS, example: 'spam' })
  @IsIn(MESSAGE_REPORT_REASONS)
  reason!: MessageReportReason;

  @ApiPropertyOptional({
    example: 'The group only advertises paid courses.',
    maxLength: GROUP_RULES.reportDetailsMax,
    description: 'What happened. Required when the reason is "other".',
  })
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(GROUP_RULES.reportDetailsMax)
  details?: string;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'Also leave the group (members only; ignored for anyone else).',
  })
  @IsOptional()
  @IsBoolean()
  alsoLeave?: boolean;
}
