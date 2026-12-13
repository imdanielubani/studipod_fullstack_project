import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  ADMIN_USERS_RULES,
  BLOCK_REASONS,
  PLANS,
  USER_ACTIONS,
  USER_LIST_STATUSES,
  USER_TABS,
  type BlockReason,
  type Plan,
  type UserActionKind,
  type UserListStatus,
  type UserTab,
} from '../admin-users.constants';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
const ID = /^[a-z0-9-]{1,80}$/;

export class ListUsersQueryDto {
  @ApiPropertyOptional({ enum: USER_TABS, default: 'all' })
  @IsOptional()
  @IsIn(USER_TABS)
  tab?: UserTab;

  @ApiPropertyOptional({
    example: 'Chiamaka',
    description: 'Names match in part; an email or a user ID (`usr_2f81c0aa`) must match exactly.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(ADMIN_USERS_RULES.searchMaxLength)
  search?: string;

  @ApiPropertyOptional({ example: 'NG', description: 'Home country (ISO code).' })
  @IsOptional()
  @Matches(/^[A-Z]{2}$/)
  country?: string;

  @ApiPropertyOptional({ example: 'ielts-academic', description: 'Exam id.' })
  @IsOptional()
  @Matches(ID)
  exam?: string;

  @ApiPropertyOptional({ enum: PLANS, description: 'Free or Plus (set by administrators).' })
  @IsOptional()
  @IsIn(PLANS)
  plan?: Plan;

  @ApiPropertyOptional({ enum: USER_LIST_STATUSES })
  @IsOptional()
  @IsIn(USER_LIST_STATUSES)
  status?: UserListStatus;

  @ApiPropertyOptional({ example: 'nurse-or-midwife', description: 'Profession id.' })
  @IsOptional()
  @Matches(ID)
  profession?: string;

  @ApiPropertyOptional({ example: 'bachelors', description: 'Education level id.' })
  @IsOptional()
  @Matches(ID)
  educationLevel?: string;

  @ApiPropertyOptional({ example: 1, default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}

export class StartUserActionDto {
  @ApiProperty({ enum: USER_ACTIONS, example: 'block' })
  @IsIn(USER_ACTIONS)
  action!: UserActionKind;

  @ApiPropertyOptional({
    enum: BLOCK_REASONS,
    example: 'scam-or-fraud',
    description: 'Reason category. Required when blocking; not allowed otherwise.',
  })
  @ValidateIf((o: StartUserActionDto) => o.action === 'block' || o.category !== undefined)
  @IsIn(BLOCK_REASONS)
  category?: BlockReason;

  @ApiProperty({
    example: 'Asked other candidates for money (RPT-2057).',
    maxLength: ADMIN_USERS_RULES.reasonMaxLength,
    description: 'The reason (details, when blocking). Recorded in the audit log.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(ADMIN_USERS_RULES.reasonMaxLength)
  reason!: string;
}

export class ChangePlanDto {
  @ApiProperty({ enum: PLANS, example: 'plus' })
  @IsIn(PLANS)
  plan!: Plan;

  @ApiProperty({
    example: 'Early access to study groups for the Final FRCA cohort.',
    maxLength: ADMIN_USERS_RULES.reasonMaxLength,
    description: 'Why. Recorded in the audit log.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(ADMIN_USERS_RULES.reasonMaxLength)
  reason!: string;
}

export class ConfirmUserActionDto {
  @ApiProperty({ example: '502719', description: 'The 6-digit code from the email.' })
  @Matches(/^\d{6}$/)
  code!: string;
}

export class DeclineDeactivationDto {
  @ApiProperty({
    example: 'You have 2 sessions booked this week. Cancel them first, then ask again.',
    maxLength: ADMIN_USERS_RULES.reasonMaxLength,
    description: 'Emailed to the candidate and shown in their settings.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(ADMIN_USERS_RULES.reasonMaxLength)
  message!: string;
}
