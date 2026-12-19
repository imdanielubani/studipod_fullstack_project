import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import {
  SUPPORT_STATUSES,
  SUPPORT_TOPICS,
  type SupportStatus,
  type SupportTopic,
} from '../../../modules/support/support-tickets';
import { SUPPORT_RULES } from '../support.constants';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** Help › Contact support in the webapp. */
export class CreateSupportTicketDto {
  @ApiProperty({ enum: SUPPORT_TOPICS, example: 'video', description: 'What it’s about.' })
  @IsIn(SUPPORT_TOPICS)
  topic!: SupportTopic;

  @ApiProperty({ example: 'Can’t join group call', maxLength: SUPPORT_RULES.subjectMax })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(SUPPORT_RULES.subjectMax)
  subject!: string;

  @ApiProperty({
    example: 'The call says “connecting” and never starts. I tried Chrome and Safari.',
    maxLength: SUPPORT_RULES.messageMax,
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(SUPPORT_RULES.messageMax)
  message!: string;

  @ApiPropertyOptional({
    example: 'Physiology SOE with Maya Thompson · Sun 29 Nov, 2:00 PM',
    maxLength: SUPPORT_RULES.relatedSessionMax,
    description: 'The study session it’s about, as the candidate saw it. Leave out for none.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(SUPPORT_RULES.relatedSessionMax)
  relatedSession?: string;

  @ApiProperty({
    example: true,
    description:
      'Whether to keep the browser and device (from the User-Agent header) with the ticket.',
  })
  @IsBoolean()
  includeDeviceDetails!: boolean;
}

export class SupportTicketDoc {
  @ApiProperty({ example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  id!: string;

  @ApiProperty({ example: 1042, description: 'Shown to the candidate as “ticket #1042”.' })
  number!: number;

  @ApiProperty({ enum: SUPPORT_TOPICS, example: 'video' })
  topic!: SupportTopic;

  @ApiProperty({ example: 'Can’t join group call' })
  subject!: string;

  @ApiProperty({ enum: SUPPORT_STATUSES, example: 'open' })
  status!: SupportStatus;

  @ApiProperty({ example: false })
  hasScreenshot!: boolean;

  @ApiProperty({ example: '2026-12-06T09:12:00.000Z' })
  createdAt!: string;

  @ApiProperty({
    example: true,
    description: 'Support replied and the candidate hasn’t opened the ticket since.',
  })
  unread!: boolean;

  @ApiProperty({
    example: '2026-12-06T11:40:00.000Z',
    description: 'The latest message or change.',
  })
  lastActivityAt!: string;
}

/** Help › Contact support › a ticket: the candidate answers support. */
export class ReplySupportTicketDto {
  @ApiProperty({
    example: 'Thanks, that worked. The call starts now.',
    maxLength: SUPPORT_RULES.messageMax,
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(SUPPORT_RULES.messageMax)
  message!: string;
}

export class SupportThreadEntryDoc {
  @ApiProperty({
    example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e',
    description: 'The first entry, the message the ticket was sent with, has the ticket’s id.',
  })
  id!: string;

  @ApiProperty({ enum: ['candidate', 'support'], example: 'support' })
  from!: 'candidate' | 'support';

  @ApiProperty({
    example: 'Grace Hopper',
    description: 'The candidate’s full name, or the support agent’s display name.',
  })
  authorName!: string;

  @ApiProperty({ example: 'Please refresh the page and allow camera access, then join again.' })
  body!: string;

  @ApiProperty({
    example: false,
    description: 'Read it from GET /support/tickets/{id}/messages/{messageId}/screenshot.',
  })
  hasScreenshot!: boolean;

  @ApiProperty({ example: '2026-12-06T10:02:00.000Z' })
  createdAt!: string;
}

export class SupportTicketDetailDoc extends SupportTicketDoc {
  @ApiProperty({ type: String, nullable: true, example: null })
  relatedSession!: string | null;

  @ApiProperty({
    example: true,
    description: 'False once a resolved or closed ticket is past its 7-day reopen window.',
  })
  canReply!: boolean;

  @ApiProperty({ example: true, description: 'False when the ticket is already closed.' })
  canClose!: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2026-12-13T11:40:00.000Z',
    description: 'Resolved or closed and still in the window: until when a reply reopens it.',
  })
  reopenUntil!: string | null;

  @ApiProperty({
    type: [SupportThreadEntryDoc],
    description: 'The conversation, oldest first. Internal notes of the team never appear.',
  })
  thread!: SupportThreadEntryDoc[];
}

export class SupportSummaryDoc {
  @ApiProperty({ example: 1, description: 'Tickets with a support reply not opened yet.' })
  unread!: number;
}
