import { ApiProperty } from '@nestjs/swagger';
import {
  CANT_MESSAGE_REASONS,
  DELIVERY_STATUSES,
} from '../../../modules/messaging/messaging.constants';

// Swagger shapes of the webapp Messages responses.

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-12T10:00:00.000Z';

export class PresenceDoc {
  @ApiProperty({ example: false }) isOnline!: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    example: AT,
    description: 'When their app was last open; null if never.',
  })
  lastSeenAt!: string | null;
}

export class MessagePersonDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Sarah Kelly' }) fullName!: string;
  @ApiProperty({ example: 'Sarah' }) firstName!: string;
  @ApiProperty({ example: 'SK' }) initials!: string;
  @ApiProperty({ type: String, nullable: true }) avatarUrl!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Medical doctor' }) profession!:
    string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Manchester' }) city!: string | null;
  @ApiProperty({
    type: PresenceDoc,
    nullable: true,
    description:
      'Null when either person turned off their online status, or one of them blocked the other.',
  })
  presence!: PresenceDoc | null;
}

class LastMessageDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'See you at 7',
    description: 'Null when StudiPod removed the message.',
  })
  text!: string | null;
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({ example: true }) fromMe!: boolean;
  @ApiProperty({
    enum: DELIVERY_STATUSES,
    nullable: true,
    description: 'Only on the candidate’s own messages.',
  })
  status!: string | null;
}

export class ConversationDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ type: MessagePersonDoc }) partner!: MessagePersonDoc;
  @ApiProperty({ type: LastMessageDoc, nullable: true }) lastMessage!: LastMessageDoc | null;
  @ApiProperty({ example: 2 }) unreadCount!: number;
  @ApiProperty({ example: false }) isMarkedUnread!: boolean;
  @ApiProperty({ example: false }) isMuted!: boolean;
  @ApiProperty({ example: false }) isArchived!: boolean;
  @ApiProperty({ example: false, description: 'A connected partner with no messages yet.' })
  isNewPartner!: boolean;
  @ApiProperty({ example: true }) canMessage!: boolean;
  @ApiProperty({
    enum: CANT_MESSAGE_REASONS,
    nullable: true,
    description:
      '"unavailable" covers a block either way and an account that isn’t active; the blocked person is never told.',
  })
  cantMessageReason!: string | null;
  @ApiProperty({ example: AT, description: 'Last message time, else when they became partners.' })
  updatedAt!: string;
}

class RestrictionDoc {
  @ApiProperty({ example: '2026-12-19T10:00:00.000Z' }) until!: string;
}

export class ConversationListDoc {
  @ApiProperty({ type: [ConversationDoc] }) items!: ConversationDoc[];
  @ApiProperty({
    example: 3,
    description: 'Conversations with unread messages or marked unread, not archived.',
  })
  unreadTotal!: number;
  @ApiProperty({ type: RestrictionDoc, nullable: true }) restriction!: RestrictionDoc | null;
}

export class UnreadDoc {
  @ApiProperty({ example: 3 }) count!: number;
}

export class MessageDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: true }) fromMe!: boolean;
  @ApiProperty({ type: String, nullable: true, example: 'See you at 7' }) text!: string | null;
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({
    enum: DELIVERY_STATUSES,
    nullable: true,
    description: 'Only on the candidate’s own messages.',
  })
  status!: string | null;
  @ApiProperty({ example: false, description: 'Removed by StudiPod: the text is null.' })
  isRemoved!: boolean;
}

export class MessagePageDoc {
  @ApiProperty({ type: [MessageDoc], description: 'Oldest first.' }) items!: MessageDoc[];
  @ApiProperty({ example: false }) hasMore!: boolean;
}

class SearchMatchDoc {
  @ApiProperty({ example: ID }) conversationId!: string;
  @ApiProperty({ type: MessageDoc }) message!: MessageDoc;
}

export class SearchPageDoc {
  @ApiProperty({ type: [SearchMatchDoc], description: 'Newest first.' }) items!: SearchMatchDoc[];
  @ApiProperty({ example: false }) hasMore!: boolean;
}

export class PresenceSettingsDoc {
  @ApiProperty({ example: true }) showOnline!: boolean;
}
