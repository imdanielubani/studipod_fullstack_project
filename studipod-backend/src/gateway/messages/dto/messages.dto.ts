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
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  CONVERSATION_FILTERS,
  MESSAGE_POLICIES,
  MESSAGING_RULES,
  type ConversationFilter,
  type MessagePolicyValue,
  type MessageReactionEmoji,
} from '../../../modules/messaging/messaging.constants';
import { MAX_MENTIONS } from '../../../modules/messaging/message-mentions';
import {
  MODERATION_RULES,
  REPORT_REASONS,
  type ReportReason,
} from '../../../modules/moderation/moderation.constants';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
const emptyToUndefined = ({ value }: TransformFnParams): unknown => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

export class ConversationsQueryDto {
  @ApiPropertyOptional({
    enum: CONVERSATION_FILTERS,
    default: 'all',
    description:
      '`requests`: message requests waiting for the candidate’s answer (they show nowhere else). `groups`: study group chats that aren’t archived.',
  })
  @IsOptional()
  @IsIn(CONVERSATION_FILTERS)
  filter?: ConversationFilter;
}

export class StartConversationDto {
  @ApiProperty({
    example: ID,
    description:
      'The other candidate: a partner, or anyone whose "Who can message you" allows a message request.',
  })
  @IsUUID()
  partnerId!: string;
}

export class MessagesQueryDto {
  @ApiPropertyOptional({ example: ID, description: 'Load the messages before this one.' })
  @IsOptional()
  @IsUUID()
  before?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: MESSAGING_RULES.maxPageSize, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MESSAGING_RULES.maxPageSize)
  limit?: number;
}

export class StoryReplyDto {
  @ApiProperty({
    example: ID,
    description:
      'A study partner’s story that is live now and that the candidate can see (neither blocked the other).',
  })
  @IsUUID()
  storyId!: string;

  @ApiProperty({
    example: 'Good luck with the viva!',
    minLength: 1,
    maxLength: MESSAGING_RULES.textMax,
    description: 'The reply: text, or one emoji from the quick reactions (1 to 2000 characters).',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(MESSAGING_RULES.textMax)
  text!: string;
}

export class SendMessageDto {
  @ApiProperty({
    example: 'Are we still on for 7pm?',
    minLength: 1,
    maxLength: MESSAGING_RULES.textMax,
    description:
      'With `sharedPostId` or `sharedProfileId` it is an optional note: send an empty string for none (up to 2000 characters).',
  })
  @Transform(trim)
  @ValidateIf(
    (dto: SendMessageDto) => dto.sharedPostId === undefined && dto.sharedProfileId === undefined,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(MESSAGING_RULES.textMax)
  text!: string;

  @ApiPropertyOptional({
    example: ID,
    description:
      'Sends a Feed post or reel to the chat. It must be live and shared with the sender; people in the chat it isn’t shared with see that it isn’t available.',
  })
  @IsOptional()
  @IsUUID()
  sharedPostId?: string;

  @ApiPropertyOptional({
    example: ID,
    description:
      'Sends a candidate’s profile to the chat as a card (not with `sharedPostId`). The account must be active and neither person blocked the other; each person in the chat sees it as unavailable when that isn’t so for them.',
  })
  @IsOptional()
  @IsUUID()
  sharedProfileId?: string;

  @ApiPropertyOptional({
    example: ID,
    description:
      'Replies to this message in the same conversation (not one removed or deleted for everyone).',
  })
  @IsOptional()
  @IsUUID()
  replyToId?: string;

  @ApiPropertyOptional({
    type: [String],
    example: [ID],
    maxItems: MAX_MENTIONS,
    description:
      'Study group chats: the ids of members mentioned as "@Full Name" in `text`. Kept only for current members (not the sender) whose "@Full Name" is in the text; ignored in one-to-one conversations. They get "mentioned you" instead of the new group message notice, even when they muted the group.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_MENTIONS)
  @IsUUID('all', { each: true })
  mentions?: string[];
}

export class EditMessageDto {
  @ApiProperty({
    example: 'Are we still on for 8pm?',
    minLength: 1,
    maxLength: MESSAGING_RULES.textMax,
    description: 'The new text. Allowed for 15 minutes after sending, on your own messages.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(MESSAGING_RULES.textMax)
  text!: string;
}

export class ReactionDto {
  @ApiProperty({
    enum: MESSAGING_RULES.reactions,
    example: '👍',
    description: 'One reaction per person per message; a new one replaces yours.',
  })
  @IsIn(MESSAGING_RULES.reactions)
  emoji!: MessageReactionEmoji;
}

export class UpdateConversationDto {
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isMuted?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  isArchived?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  isMarkedUnread?: boolean;
}

export class ReportMessagesDto {
  @ApiProperty({ example: ID })
  @IsUUID()
  conversationId!: string;

  @ApiPropertyOptional({
    type: [String],
    example: [ID],
    description:
      'The other person’s messages in this conversation (at most 20). Leave empty to report the person. In a study group’s chat at least one is required, all from the same member: that member is reported.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MODERATION_RULES.maxReportedMessages)
  @IsUUID('all', { each: true })
  messageIds?: string[];

  @ApiProperty({
    enum: REPORT_REASONS,
    example: 'harassment',
    description:
      'With messages: spam, harassment, offensive or other. Reporting the person: any reason.',
  })
  @IsIn(REPORT_REASONS)
  reason!: ReportReason;

  @ApiPropertyOptional({
    example: 'Keeps sending the same link after I asked him to stop.',
    maxLength: MODERATION_RULES.reportDetailsMax,
    description: 'Required when the reason is "other".',
  })
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(MODERATION_RULES.reportDetailsMax)
  details?: string;

  @ApiProperty({
    example: false,
    description:
      'Also block them. The block joins the report’s case in Moderation, so the team gets one alert.',
  })
  @IsBoolean()
  alsoBlock!: boolean;
}

export class SearchMessagesQueryDto {
  @ApiProperty({
    example: 'anticoagulant',
    minLength: MESSAGING_RULES.searchMin,
    maxLength: MESSAGING_RULES.searchMax,
    description: 'Words to find in message text, any case.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(MESSAGING_RULES.searchMin)
  @MaxLength(MESSAGING_RULES.searchMax)
  q!: string;

  @ApiPropertyOptional({ example: ID, description: 'The matches older than this message.' })
  @IsOptional()
  @IsUUID()
  before?: string;
}

/** Send one or both. */
export class PresenceSettingsDto {
  @ApiPropertyOptional({
    example: true,
    description:
      'Let the people you talk to see when you’re online and when you were last seen. Off also hides theirs from you.',
  })
  @IsOptional()
  @IsBoolean()
  showOnline?: boolean;

  @ApiPropertyOptional({
    example: true,
    description:
      'Read receipts: the people you talk to see "Seen" on what they sent you. Off also hides "Seen" on what you send (receipts show only when both people have them on).',
  })
  @IsOptional()
  @IsBoolean()
  readReceipts?: boolean;

  @ApiPropertyOptional({
    enum: MESSAGE_POLICIES,
    example: 'everyone',
    description:
      'Who can send the candidate a message request: `everyone` (any candidate), `partnersGroups` (partners and people who share an active study group with them) or `partners` (partners only). Requests already sent stay.',
  })
  @IsOptional()
  @IsIn(MESSAGE_POLICIES)
  whoCanMessage?: MessagePolicyValue;
}

export class DeclineRequestDto {
  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'Also block the person who sent it (source "messages").',
  })
  @IsOptional()
  @IsBoolean()
  alsoBlock?: boolean;
}
