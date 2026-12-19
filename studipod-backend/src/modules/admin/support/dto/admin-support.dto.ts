import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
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
  SUPPORT_PRIORITIES,
  SUPPORT_STATUSES,
  SUPPORT_THREAD_RULES,
  SUPPORT_TOPICS,
  type SupportPriority,
  type SupportStatus,
  type SupportTopic,
} from '../../../support/support-tickets';
import {
  ADMIN_SUPPORT_RULES,
  ADMIN_TICKET_FILTERS,
  type AdminTicketFilter,
} from '../admin-support.constants';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ASSIGNEE = /^(me|unassigned|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** Support › Tickets: tabs, filters, search and the page. */
export class AdminTicketsQueryDto {
  @ApiPropertyOptional({ enum: ADMIN_TICKET_FILTERS, default: 'all' })
  @IsOptional()
  @IsIn(ADMIN_TICKET_FILTERS)
  status?: AdminTicketFilter;

  @ApiPropertyOptional({ enum: SUPPORT_PRIORITIES })
  @IsOptional()
  @IsIn(SUPPORT_PRIORITIES)
  priority?: SupportPriority;

  @ApiPropertyOptional({ enum: SUPPORT_TOPICS, description: 'The category.' })
  @IsOptional()
  @IsIn(SUPPORT_TOPICS)
  topic?: SupportTopic;

  @ApiPropertyOptional({
    example: 'me',
    description: '"me", "unassigned" or an administrator id.',
  })
  @IsOptional()
  @Matches(ASSIGNEE)
  assignee?: string;

  @ApiPropertyOptional({
    maxLength: ADMIN_SUPPORT_RULES.searchMaxLength,
    example: 'TCK-1042',
    description: 'Ticket number (TCK-1042 or 1042), subject, or the candidate’s name or email.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(ADMIN_SUPPORT_RULES.searchMaxLength)
  search?: string;

  @ApiPropertyOptional({ example: '2026-12-01', description: 'Sent on or after (UTC).' })
  @IsOptional()
  @Matches(DATE)
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-19', description: 'Sent on or before (UTC).' })
  @IsOptional()
  @Matches(DATE)
  to?: string;

  @ApiPropertyOptional({ example: 1, default: 1, minimum: 1, maximum: ADMIN_SUPPORT_RULES.maxPage })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(ADMIN_SUPPORT_RULES.maxPage)
  page?: number;
}

export class AdminTicketReplyDto {
  @ApiProperty({
    example:
      'Thanks for the details. Please refresh the page and allow camera access, then join again.',
    maxLength: SUPPORT_THREAD_RULES.agentMessageMax,
    description: 'Sent to the candidate: on the ticket, in-app and by email.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(SUPPORT_THREAD_RULES.agentMessageMax)
  message!: string;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description:
      'Reply and resolve: the ticket becomes resolved instead of waiting on the candidate.',
  })
  @IsOptional()
  @IsBoolean()
  resolve?: boolean;
}

export class AdminTicketNoteDto {
  @ApiProperty({
    example: 'Checked the session logs: the camera permission was blocked.',
    maxLength: SUPPORT_THREAD_RULES.agentMessageMax,
    description: 'Only administrators ever see internal notes.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(SUPPORT_THREAD_RULES.agentMessageMax)
  note!: string;
}

export class AdminTicketAssignDto {
  @ApiProperty({
    type: String,
    nullable: true,
    format: 'uuid',
    description: 'An active administrator who holds tickets.reply, or null to unassign.',
  })
  @ValidateIf((_object: unknown, value: unknown) => value !== null)
  @IsUUID('all')
  administratorId!: string | null;
}

export class AdminTicketUpdateDto {
  @ApiPropertyOptional({ enum: SUPPORT_STATUSES })
  @IsOptional()
  @IsIn(SUPPORT_STATUSES)
  status?: SupportStatus;

  @ApiPropertyOptional({ enum: SUPPORT_PRIORITIES })
  @IsOptional()
  @IsIn(SUPPORT_PRIORITIES)
  priority?: SupportPriority;

  @ApiPropertyOptional({ enum: SUPPORT_TOPICS, description: 'The category.' })
  @IsOptional()
  @IsIn(SUPPORT_TOPICS)
  topic?: SupportTopic;
}
