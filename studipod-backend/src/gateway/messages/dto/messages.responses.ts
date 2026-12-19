import { ApiProperty } from '@nestjs/swagger';
import { GROUP_ROLES } from '../../../modules/groups/groups.constants';
import {
  ATTACHMENT_KINDS,
  CANT_MESSAGE_REASONS,
  CONVERSATION_KINDS,
  DELIVERY_STATUSES,
  MESSAGE_POLICIES,
  MESSAGING_RULES,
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

export class MessageSenderDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Chidi Okafor' }) fullName!: string;
  @ApiProperty({ example: 'Chidi' }) firstName!: string;
  @ApiProperty({ example: 'CO' }) initials!: string;
  @ApiProperty({ type: String, nullable: true }) avatarUrl!: string | null;
  @ApiProperty({
    enum: GROUP_ROLES,
    nullable: true,
    example: 'moderator',
    description: 'Their role in the group now; null when they are no longer in it.',
  })
  role!: string | null;
}

export class ConversationGroupDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Final FRCA, Sep 2027' }) name!: string;
  @ApiProperty({ example: 'FF' }) initials!: string;
  @ApiProperty({ example: 6 }) memberCount!: number;
  @ApiProperty({ enum: GROUP_ROLES, example: 'member', description: 'The candidate’s role.' })
  myRole!: string;
  @ApiProperty({
    enum: ['active', 'suspended'],
    example: 'active',
    description: 'Suspended by StudiPod: read-only until restored.',
  })
  status!: string;
}

export class FileSummaryDoc {
  @ApiProperty({ enum: ATTACHMENT_KINDS, example: 'pdf' }) kind!: string;
  @ApiProperty({ example: 'Pharmacology notes.pdf' }) name!: string;
}

export class AttachmentDoc extends FileSummaryDoc {
  @ApiProperty({ example: 'application/pdf' }) contentType!: string;
  @ApiProperty({ example: 482133 }) sizeBytes!: number;
  @ApiProperty({ type: Number, nullable: true, example: null, description: 'Images only.' })
  width!: number | null;
  @ApiProperty({ type: Number, nullable: true, example: null, description: 'Images only.' })
  height!: number | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'A short-lived signed link that shows the file in the browser. Null when file storage isn’t set up. Load the message again for a new link after `urlExpiresAt`.',
  })
  url!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'The same file as a download: the browser saves it under `name` instead of showing it. Expires with `url`.',
  })
  downloadUrl!: string | null;
  @ApiProperty({ type: String, nullable: true, example: AT }) urlExpiresAt!: string | null;
}

class SharedPostAuthorDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Amara Okafor' }) fullName!: string;
  @ApiProperty({ example: 'AO' }) initials!: string;
  @ApiProperty({ type: String, nullable: true, example: null }) avatarUrl!: string | null;
}

export class SharedPostDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({
    example: true,
    description:
      'False when it was deleted, removed or hidden, or isn’t shared with the person reading. The other fields are then null, false or 0.',
  })
  isAvailable!: boolean;
  @ApiProperty({ enum: ['post', 'reel'], nullable: true, example: 'post' })
  kind!: 'post' | 'reel' | null;
  @ApiProperty({ type: SharedPostAuthorDoc, nullable: true })
  author!: SharedPostAuthorDoc | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Three tips for the viva',
    description: 'The caption, cut to 200 characters.',
  })
  text!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description: 'The first photo, or a video’s cover still. Signed: lasts a few minutes.',
  })
  imageUrl!: string | null;
  @ApiProperty({ example: false, description: 'A reel, or a post that starts with a video.' })
  isVideo!: boolean;
  @ApiProperty({ example: 2, description: 'Photos and videos in a post (0 for reels).' })
  mediaCount!: number;
}

export class SharedProfileDoc {
  @ApiProperty({ example: ID, description: 'The candidate’s user id.' }) id!: string;
  @ApiProperty({
    example: true,
    description:
      'False when the account is closed, suspended or blocked, or either person blocked the other. The other fields are then null, empty or false.',
  })
  isAvailable!: boolean;
  @ApiProperty({ type: String, nullable: true, example: 'Amara Okafor' })
  fullName!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'AO' })
  initials!: string | null;
  @ApiProperty({ type: String, nullable: true, example: null, description: 'Profile photo link.' })
  avatarUrl!: string | null;
  @ApiProperty({
    example: 'Final FRCA',
    description: 'Their main exam; empty without one.',
  })
  exam!: string;
  @ApiProperty({ example: false, description: 'A study partner of the person reading.' })
  isPartner!: boolean;
  @ApiProperty({
    example: false,
    description: 'The person reading’s own profile (the app opens their own profile page).',
  })
  isMe!: boolean;
}

export class StoryReplyPreviewDoc {
  @ApiProperty({ example: ID, description: 'The story’s id.' }) id!: string;
  @ApiProperty({
    example: true,
    description:
      'False once the story ran out (24 hours), was deleted or removed, or the person reading may no longer see it (no longer partners, or blocked either way). Checked on every read; the other fields are then null. The reply’s text stays.',
  })
  isAvailable!: boolean;
  @ApiProperty({ enum: ['photo', 'video'], nullable: true, example: 'photo' })
  kind!: 'photo' | 'video' | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description:
      'The photo or the video’s cover still, for the small preview. Signed: lasts a few minutes, and never given once the story is unavailable.',
  })
  imageUrl!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: ID,
    description: 'Whose story it is (to open it in the story viewer). Null when unavailable.',
  })
  ownerId!: string | null;
  @ApiProperty({ type: String, nullable: true, example: AT, description: 'When it runs out.' })
  expiresAt!: string | null;
}

class LastMessageDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'See you at 7',
    description: 'Null when StudiPod removed the message or the sender deleted it for everyone.',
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
  @ApiProperty({ example: false, description: 'Deleted for everyone by the sender: text is null.' })
  isDeleted!: boolean;
  @ApiProperty({
    type: FileSummaryDoc,
    nullable: true,
    description: 'Its file (the text is empty when sent without a caption).',
  })
  attachment!: FileSummaryDoc | null;
  @ApiProperty({
    example: false,
    description: 'It carries a Feed post or reel ("Shared a post" when the text is empty).',
  })
  isSharedPost!: boolean;
  @ApiProperty({
    example: false,
    description: 'It carries a candidate’s profile ("Shared a profile" when the text is empty).',
  })
  isSharedProfile!: boolean;
  @ApiProperty({
    example: false,
    description:
      'It replies to a study partner’s story: "Replied to your story: <text>" for the story’s owner, "You replied to their story" for the sender.',
  })
  isStoryReply!: boolean;
  @ApiProperty({
    type: MessageSenderDoc,
    nullable: true,
    description: 'Who sent it, in a study group’s chat. Null in one-to-one conversations.',
  })
  sender!: MessageSenderDoc | null;
  @ApiProperty({
    example: false,
    description:
      'In a study group’s chat: the candidate blocked its sender (the app can hide or collapse it). Only ever says whether the candidate blocked them, never the other way round. False in one-to-one conversations and on the candidate’s own messages.',
  })
  senderBlockedByYou!: boolean;
}

class RequestDoc {
  @ApiProperty({
    example: false,
    description:
      'The candidate sent it. It stays waiting for them even if the other person deleted it.',
  })
  fromMe!: boolean;
}

export class ConversationDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({
    enum: CONVERSATION_KINDS,
    example: 'direct',
    description:
      '`direct`: one-to-one (see `partner`). `group`: a study group’s chat (see `group`).',
  })
  kind!: string;
  @ApiProperty({
    type: MessagePersonDoc,
    nullable: true,
    description: 'The other person. Null for a study group’s chat.',
  })
  partner!: MessagePersonDoc | null;
  @ApiProperty({
    type: ConversationGroupDoc,
    nullable: true,
    description: 'The study group. Null for one-to-one conversations.',
  })
  group!: ConversationGroupDoc | null;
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
      '"unavailable" covers a block either way and an account that isn’t active; the blocked person is never told. "requestPending": a message request waits for an answer. "groupSuspended": the study group is suspended and read-only.',
  })
  cantMessageReason!: string | null;
  @ApiProperty({
    type: RequestDoc,
    nullable: true,
    description:
      'A message request waiting for an answer. Null for partners and accepted requests.',
  })
  request!: RequestDoc | null;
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
    description:
      'Conversations with unread messages or marked unread, not archived. Message requests don’t count.',
  })
  unreadTotal!: number;
  @ApiProperty({ example: 1, description: 'Message requests waiting for the candidate’s answer.' })
  requestsCount!: number;
  @ApiProperty({ type: RestrictionDoc, nullable: true }) restriction!: RestrictionDoc | null;
}

export class UnreadDoc {
  @ApiProperty({ example: 3 }) count!: number;
}

class ReplyDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: false }) fromMe!: boolean;
  @ApiProperty({
    type: MessageSenderDoc,
    nullable: true,
    description: 'Who wrote it, in a study group’s chat. Null in one-to-one conversations.',
  })
  sender!: MessageSenderDoc | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Shall we do Physiology next?',
    description: 'At most 200 characters. Null when it was removed or deleted for everyone.',
  })
  text!: string | null;
  @ApiProperty({ type: FileSummaryDoc, nullable: true, description: 'The file it carried.' })
  attachment!: FileSummaryDoc | null;
  @ApiProperty({ example: false }) isRemoved!: boolean;
  @ApiProperty({ example: false }) isDeleted!: boolean;
}

class MentionDoc {
  @ApiProperty({ example: ID }) userId!: string;
  @ApiProperty({ example: 'Sarah Okafor', description: 'Their full name, as written after "@".' })
  name!: string;
  @ApiProperty({ example: false, description: 'The candidate reading is the one mentioned.' })
  isMe!: boolean;
}

class ReactionDoc {
  @ApiProperty({ enum: MESSAGING_RULES.reactions, example: '👍' }) emoji!: string;
  @ApiProperty({ example: 1 }) count!: number;
  @ApiProperty({ example: true, description: 'This candidate chose it.' }) isMine!: boolean;
}

export class MessageDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: true }) fromMe!: boolean;
  @ApiProperty({
    type: MessageSenderDoc,
    nullable: true,
    description:
      'Who sent it, in a study group’s chat ("Chidi Okafor · Moderator"). Null in one-to-one conversations.',
  })
  sender!: MessageSenderDoc | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'See you at 7',
    description:
      'Null when StudiPod removed it or the sender deleted it for everyone. Empty for a file sent without a caption.',
  })
  text!: string | null;
  @ApiProperty({
    type: AttachmentDoc,
    nullable: true,
    description: 'Its file: a JPG, PNG or WebP image, or a PDF. Null when removed or deleted.',
  })
  attachment!: AttachmentDoc | null;
  @ApiProperty({
    type: SharedPostDoc,
    nullable: true,
    description:
      'A Feed post or reel sent with it (the text is then an optional note). Null when none, or removed or deleted.',
  })
  sharedPost!: SharedPostDoc | null;
  @ApiProperty({
    type: SharedProfileDoc,
    nullable: true,
    description:
      'A candidate’s profile sent with it (the text is then an optional note). Each person in the chat sees it as they may: unavailable when blocked either way or the account is closed. Null when none, or removed or deleted.',
  })
  sharedProfile!: SharedProfileDoc | null;
  @ApiProperty({
    type: StoryReplyPreviewDoc,
    nullable: true,
    description:
      'The study partner’s story this message replies to (the text is the reply): "Replied to your story" for its owner, "You replied to their story" for the sender. Null when none, or removed or deleted.',
  })
  story!: StoryReplyPreviewDoc | null;
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({
    enum: DELIVERY_STATUSES,
    nullable: true,
    description:
      'Only on the candidate’s own messages. A message request stays "sent" until it is accepted. Study group messages are always "sent" (no delivered or seen in groups).',
  })
  status!: string | null;
  @ApiProperty({ example: false, description: 'Removed by StudiPod: the text is null.' })
  isRemoved!: boolean;
  @ApiProperty({ example: false, description: 'Deleted for everyone by the sender.' })
  isDeleted!: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description: 'When the sender last edited it; null if never.',
  })
  editedAt!: string | null;
  @ApiProperty({ type: ReplyDoc, nullable: true, description: 'The message this one replies to.' })
  replyTo!: ReplyDoc | null;
  @ApiProperty({
    type: [ReactionDoc],
    description: 'Emojis on it, in the order they are offered. Empty when removed or deleted.',
  })
  reactions!: ReactionDoc[];
  @ApiProperty({
    type: [MentionDoc],
    description:
      'People mentioned with "@Full Name" in a study group’s chat, in the order they were stored. The app highlights "@" plus each name in the text. Empty in one-to-one conversations and when removed or deleted.',
  })
  mentions!: MentionDoc[];
  @ApiProperty({
    example: false,
    description:
      'In a study group’s chat: the candidate blocked its sender (the app can hide or collapse it). Only ever says whether the candidate blocked them, never the other way round. False in one-to-one conversations and on the candidate’s own messages.',
  })
  senderBlockedByYou!: boolean;
}

export class StoryReplyDoc {
  @ApiProperty({ example: ID, description: 'The one-to-one conversation it went to.' })
  conversationId!: string;
  @ApiProperty({ type: MessageDoc, description: 'The reply, with its `story` preview.' })
  message!: MessageDoc;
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
  @ApiProperty({
    example: true,
    description: 'Read receipts. On by default; "Seen" shows only when both people have them on.',
  })
  readReceipts!: boolean;
  @ApiProperty({
    enum: MESSAGE_POLICIES,
    example: 'everyone',
    description: 'Who can send the candidate a message request. `everyone` by default.',
  })
  whoCanMessage!: string;
}
