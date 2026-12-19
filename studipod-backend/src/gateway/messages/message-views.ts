import type { PrismaService } from '../../database/prisma.service';
import type { ObjectStorage, SignedLink } from '../../integrations/cloudflare-r2/object-storage';
import {
  ATTACHMENT_SELECT,
  attachmentView,
  fileSummary,
  signedLinks,
  type AttachmentRow,
  type AttachmentView,
  type FileSummaryView,
} from '../../modules/messaging/message-attachment-views';
import { ROLE_TO_API } from '../../modules/groups/group-rules';
import type { GroupRole } from '../../modules/groups/groups.constants';
import { fullName } from '../../modules/matching/matching-pool.service';
import { mentionName } from '../../modules/messaging/message-mentions';
import { deliveryStatus } from '../../modules/messaging/message-rules';
import {
  MESSAGING_RULES as RULES,
  type DeliveryStatus,
} from '../../modules/messaging/messaging.constants';
import { sharedPostCards, unavailablePost, type SharedPostView } from '../feed/feed-shared-posts';
import {
  sharedProfileCards,
  unavailableProfile,
  type SharedProfileView,
} from '../feed/feed-shared-profiles';
import { storyReplyCards, unavailableStory, type StoryReplyView } from '../feed/feed-story-replies';

export {
  ATTACHMENT_SELECT,
  attachmentView,
  fileSummary,
  signedLinks,
  type AttachmentRow,
  type AttachmentView,
  type FileSummaryView,
};

/** Who sent a message in a study group's chat, with their role there now. */
export interface MessageSenderView {
  readonly id: string;
  readonly fullName: string;
  readonly firstName: string;
  readonly initials: string;
  readonly avatarUrl: string | null;
  /** Null when they are no longer in the group. */
  readonly role: GroupRole | null;
}

/** The message a reply quotes. Its text is null when it was removed or deleted for everyone. */
export interface ReplyView {
  readonly id: string;
  readonly fromMe: boolean;
  /** Who wrote it, in a study group's chat; null in one-to-one conversations. */
  readonly sender: MessageSenderView | null;
  readonly text: string | null;
  /** The file it carried; null when it had none or is gone. */
  readonly attachment: FileSummaryView | null;
  readonly isRemoved: boolean;
  readonly isDeleted: boolean;
}

/** One emoji on a message: how many people chose it and whether this person did. */
export interface ReactionView {
  readonly emoji: string;
  readonly count: number;
  readonly isMine: boolean;
}

/** Someone named with "@" in a study group message. */
export interface MentionView {
  readonly userId: string;
  /** Their full name, as written after "@" in the text. */
  readonly name: string;
  /** The person reading. */
  readonly isMe: boolean;
}

export interface MessageView {
  readonly id: string;
  readonly fromMe: boolean;
  /** Who sent it, in a study group's chat; null in one-to-one conversations. */
  readonly sender: MessageSenderView | null;
  /**
   * Null when StudiPod removed it or the sender deleted it for everyone. Empty when it is a
   * file without a caption.
   */
  readonly text: string | null;
  /** Its file; null when it has none, or it was removed or deleted. */
  readonly attachment: AttachmentView | null;
  /**
   * A Feed post or reel sent with it (the text is the optional note); null when none, or the
   * message was removed or deleted.
   */
  readonly sharedPost: SharedPostView | null;
  /**
   * A candidate's profile sent with it (the text is the optional note); null when none, or
   * the message was removed or deleted.
   */
  readonly sharedProfile: SharedProfileView | null;
  /**
   * The study partner's story this message replies to (the text is the reply); null when
   * none, or the message was removed or deleted.
   */
  readonly story: StoryReplyView | null;
  readonly at: string;
  readonly status: DeliveryStatus | null;
  /** Removed by StudiPod. */
  readonly isRemoved: boolean;
  /** Deleted for everyone by the sender. */
  readonly isDeleted: boolean;
  /** When the sender last changed the text; null if never. */
  readonly editedAt: string | null;
  readonly replyTo: ReplyView | null;
  readonly reactions: ReactionView[];
  /** People mentioned with "@" (study group chats); empty when none or the text is gone. */
  readonly mentions: MentionView[];
  /**
   * In a study group's chat: this person blocked the sender. Never says whether the sender
   * blocked them. False in one-to-one conversations and on their own messages.
   */
  readonly senderBlockedByYou: boolean;
}

/** The columns a message view is drawn from. */
export interface MessageRow {
  readonly id: string;
  readonly conversationId: string;
  readonly senderId: string;
  readonly body: string;
  readonly createdAt: Date;
  readonly deliveredAt: Date | null;
  readonly seenAt: Date | null;
  readonly removedAt: Date | null;
  readonly editedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly replyToId: string | null;
  /** A Feed post or reel sent to the chat. */
  readonly sharedPostId?: string | null;
  /** A candidate's profile sent to the chat. */
  readonly sharedProfileId?: string | null;
  /** A study partner's story it replies to. */
  readonly storyId?: string | null;
}

interface QuotedRow {
  readonly id: string;
  readonly senderId: string;
  readonly body: string;
  readonly removedAt: Date | null;
  readonly deletedAt: Date | null;
}

/** Replies, reactions and files for a set of messages, loaded together. */
export interface MessageDetails {
  readonly quoted: ReadonlyMap<string, QuotedRow>;
  readonly reactions: ReadonlyMap<string, readonly { userId: string; emoji: string }[]>;
  /** The files of the messages and of the messages they quote. */
  readonly attachments: ReadonlyMap<string, AttachmentRow>;
  /** Signed links for the files of the messages themselves. */
  readonly links: ReadonlyMap<string, SignedLink>;
  /** Conversations where "Seen" isn't shown: either person turned read receipts off. */
  readonly receiptsOff: ReadonlySet<string>;
  /** Study group chats among the messages' conversations: conversation id to group id. */
  readonly groupOf: ReadonlyMap<string, string>;
  /** Senders in group chats, keyed "groupId:userId". */
  readonly senders: ReadonlyMap<string, MessageSenderView>;
  /** Senders this person blocked (one direction only). */
  readonly blockedByMe: ReadonlySet<string>;
  /** People mentioned in each message: user id and full name. */
  readonly mentions?: ReadonlyMap<string, readonly { userId: string; name: string }[]>;
  /** Shared Feed posts as the person reading may see them, by post id. */
  readonly sharedPosts?: ReadonlyMap<string, SharedPostView>;
  /** Shared profiles as the person reading may see them, by user id. */
  readonly sharedProfiles?: ReadonlyMap<string, SharedProfileView>;
  /** Stories replied to, as the person reading may see them, by story id. */
  readonly stories?: ReadonlyMap<string, StoryReplyView>;
}

const NO_DETAILS: MessageDetails = {
  quoted: new Map(),
  reactions: new Map(),
  attachments: new Map(),
  links: new Map(),
  receiptsOff: new Set(),
  groupOf: new Map(),
  senders: new Map(),
  blockedByMe: new Set(),
};

/** Longest quoted text in a reply; the rest is cut with "…". */
export const REPLY_PREVIEW_MAX = 200;

const isGone = (row: { removedAt: Date | null; deletedAt: Date | null }): boolean =>
  row.removedAt !== null || row.deletedAt !== null;

function preview(body: string): string {
  return body.length > REPLY_PREVIEW_MAX ? `${body.slice(0, REPLY_PREVIEW_MAX - 1)}…` : body;
}

/** The emojis on one message, in the order they are offered. */
function reactionViews(
  rows: readonly { userId: string; emoji: string }[],
  userId: string,
): ReactionView[] {
  const order: readonly string[] = RULES.reactions;
  const byEmoji = new Map<string, { count: number; isMine: boolean }>();
  for (const row of rows) {
    const entry = byEmoji.get(row.emoji) ?? { count: 0, isMine: false };
    byEmoji.set(row.emoji, {
      count: entry.count + 1,
      isMine: entry.isMine || row.userId === userId,
    });
  }
  return [...byEmoji.entries()]
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([emoji, entry]) => ({ emoji, ...entry }));
}

export function messageView(
  row: MessageRow,
  userId: string,
  details: MessageDetails = NO_DETAILS,
): MessageView {
  const fromMe = row.senderId === userId;
  const gone = isGone(row);
  const quoted = row.replyToId ? details.quoted.get(row.replyToId) : undefined;
  const file = gone ? undefined : details.attachments.get(row.id);
  const quotedFile = quoted && !isGone(quoted) ? details.attachments.get(quoted.id) : undefined;
  const groupId = details.groupOf.get(row.conversationId);
  const senderOf = (senderId: string): MessageSenderView | null =>
    groupId ? (details.senders.get(`${groupId}:${senderId}`) ?? null) : null;
  return {
    id: row.id,
    fromMe,
    sender: senderOf(row.senderId),
    text: gone ? null : row.body,
    attachment: file ? attachmentView(file, details.links.get(row.id) ?? null) : null,
    sharedPost:
      gone || !row.sharedPostId
        ? null
        : (details.sharedPosts?.get(row.sharedPostId) ?? unavailablePost(row.sharedPostId)),
    sharedProfile:
      gone || !row.sharedProfileId
        ? null
        : (details.sharedProfiles?.get(row.sharedProfileId) ??
          unavailableProfile(row.sharedProfileId)),
    story:
      gone || !row.storyId
        ? null
        : (details.stories?.get(row.storyId) ?? unavailableStory(row.storyId)),
    at: row.createdAt.toISOString(),
    // Study groups show "sent" only: no delivered or seen ticks.
    status: !fromMe
      ? null
      : groupId
        ? 'sent'
        : deliveryStatus(
            details.receiptsOff.has(row.conversationId) ? { ...row, seenAt: null } : row,
          ),
    isRemoved: row.removedAt !== null,
    isDeleted: row.removedAt === null && row.deletedAt !== null,
    editedAt: gone || !row.editedAt ? null : row.editedAt.toISOString(),
    replyTo: quoted
      ? {
          id: quoted.id,
          fromMe: quoted.senderId === userId,
          sender: senderOf(quoted.senderId),
          text: isGone(quoted) ? null : preview(quoted.body),
          attachment: quotedFile ? fileSummary(quotedFile) : null,
          isRemoved: quoted.removedAt !== null,
          isDeleted: quoted.removedAt === null && quoted.deletedAt !== null,
        }
      : null,
    reactions: gone ? [] : reactionViews(details.reactions.get(row.id) ?? [], userId),
    mentions: gone
      ? []
      : (details.mentions?.get(row.id) ?? []).map((mention) => ({
          ...mention,
          isMe: mention.userId === userId,
        })),
    senderBlockedByYou: groupId !== undefined && !fromMe && details.blockedByMe.has(row.senderId),
  };
}

/** The quoted messages, reactions and files of these messages. */
export async function loadDetails(
  prisma: PrismaService,
  storage: ObjectStorage,
  rows: readonly MessageRow[],
): Promise<MessageDetails> {
  if (rows.length === 0) return NO_DETAILS;
  const replyIds = [...new Set(rows.flatMap((row) => (row.replyToId ? [row.replyToId] : [])))];
  const shownIds = rows.filter((row) => !isGone(row)).map((row) => row.id);
  const [quoted, reactions, attachments, mentionRows] = await Promise.all([
    replyIds.length === 0
      ? Promise.resolve([])
      : prisma.message.findMany({
          where: { id: { in: replyIds } },
          select: { id: true, senderId: true, body: true, removedAt: true, deletedAt: true },
        }),
    shownIds.length === 0
      ? Promise.resolve([])
      : prisma.messageReaction.findMany({
          where: { messageId: { in: shownIds } },
          orderBy: { createdAt: 'asc' },
          select: { messageId: true, userId: true, emoji: true },
        }),
    shownIds.length + replyIds.length === 0
      ? Promise.resolve([])
      : prisma.messageAttachment.findMany({
          where: { messageId: { in: [...new Set([...shownIds, ...replyIds])] } },
          select: ATTACHMENT_SELECT,
        }),
    shownIds.length === 0
      ? Promise.resolve([])
      : prisma.messageMention.findMany({
          where: { messageId: { in: shownIds } },
          orderBy: { createdAt: 'asc' },
          select: {
            messageId: true,
            userId: true,
            user: { select: { firstName: true, lastName: true } },
          },
        }),
  ]);
  const mentions = new Map<string, { userId: string; name: string }[]>();
  for (const row of mentionRows) {
    const list = mentions.get(row.messageId) ?? [];
    mentions.set(row.messageId, [...list, { userId: row.userId, name: mentionName(row.user) }]);
  }
  const byMessage = new Map<string, { userId: string; emoji: string }[]>();
  for (const reaction of reactions) {
    byMessage.set(reaction.messageId, [...(byMessage.get(reaction.messageId) ?? []), reaction]);
  }
  const shown = new Set(shownIds);
  const links = await signedLinks(
    storage,
    attachments.filter((row) => shown.has(row.messageId)),
  );
  return {
    quoted: new Map(quoted.map((row) => [row.id, row])),
    reactions: byMessage,
    attachments: new Map(attachments.map((row) => [row.messageId, row])),
    links,
    receiptsOff: NO_DETAILS.receiptsOff,
    blockedByMe: NO_DETAILS.blockedByMe,
    mentions,
    ...(await groupSenders(prisma, storage, rows, quoted)),
  };
}

/** For messages in study group chats: which conversations are groups, and their senders. */
async function groupSenders(
  prisma: PrismaService,
  storage: ObjectStorage,
  rows: readonly MessageRow[],
  quoted: readonly QuotedRow[],
): Promise<Pick<MessageDetails, 'groupOf' | 'senders'>> {
  const conversations = await prisma.conversation.findMany({
    where: {
      id: { in: [...new Set(rows.map((row) => row.conversationId))] },
      groupId: { not: null },
    },
    select: { id: true, groupId: true },
  });
  const groupOf = new Map(
    conversations.flatMap((c) => (c.groupId ? [[c.id, c.groupId] as const] : [])),
  );
  if (groupOf.size === 0) return { groupOf, senders: NO_DETAILS.senders };
  const userIds = [
    ...new Set([
      ...rows.filter((row) => groupOf.has(row.conversationId)).map((row) => row.senderId),
      ...quoted.map((row) => row.senderId),
    ]),
  ];
  const groupIds = [...new Set(groupOf.values())];
  const [people, roles] = await Promise.all([
    prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, firstName: true, lastName: true, photoKey: true },
    }),
    prisma.groupMember.findMany({
      where: { groupId: { in: groupIds }, userId: { in: userIds } },
      select: { groupId: true, userId: true, role: true },
    }),
  ]);
  const roleOf = new Map(roles.map((r) => [`${r.groupId}:${r.userId}`, ROLE_TO_API[r.role]]));
  const senders = new Map<string, MessageSenderView>();
  for (const groupId of groupIds) {
    for (const person of people) {
      const key = `${groupId}:${person.id}`;
      senders.set(key, {
        id: person.id,
        fullName: fullName(person),
        firstName: person.firstName.trim(),
        initials:
          `${person.firstName.trim().charAt(0)}${person.lastName.trim().charAt(0)}`.toUpperCase(),
        avatarUrl: storage.publicUrlOrNull(person.photoKey),
        role: roleOf.get(key) ?? null,
      });
    }
  }
  return { groupOf, senders };
}

/** Message views with their replies, reactions and files. */
export async function messageViews(
  prisma: PrismaService,
  storage: ObjectStorage,
  rows: readonly MessageRow[],
  userId: string,
): Promise<MessageView[]> {
  const sharedIds = rows.flatMap((row) =>
    row.sharedPostId && !isGone(row) ? [row.sharedPostId] : [],
  );
  const profileIds = rows.flatMap((row) =>
    row.sharedProfileId && !isGone(row) ? [row.sharedProfileId] : [],
  );
  const storyIds = rows.flatMap((row) => (row.storyId && !isGone(row) ? [row.storyId] : []));
  const [details, receiptsOff, blockedByMe, sharedPosts, sharedProfiles, stories] =
    await Promise.all([
      loadDetails(prisma, storage, rows),
      receiptsOffIn(
        prisma,
        rows.map((row) => row.conversationId),
      ),
      blockedByMeIn(
        prisma,
        userId,
        rows.map((row) => row.senderId),
      ),
      sharedIds.length === 0
        ? Promise.resolve(undefined)
        : sharedPostCards(prisma, storage, userId, sharedIds),
      profileIds.length === 0
        ? Promise.resolve(undefined)
        : sharedProfileCards(prisma, storage, userId, profileIds),
      storyIds.length === 0
        ? Promise.resolve(undefined)
        : storyReplyCards(prisma, storage, userId, storyIds),
    ]);
  return rows.map((row) =>
    messageView(row, userId, {
      ...details,
      receiptsOff,
      blockedByMe,
      sharedPosts,
      sharedProfiles,
      stories,
    }),
  );
}

/**
 * Of these senders, the ones this person blocked, in one query. One direction only: whether
 * someone blocked this person is never revealed.
 */
export async function blockedByMeIn(
  prisma: Pick<PrismaService, 'userBlock'>,
  userId: string,
  senderIds: readonly string[],
): Promise<Set<string>> {
  const ids = [...new Set(senderIds)].filter((id) => id !== userId);
  if (ids.length === 0) return new Set();
  const blocks = await prisma.userBlock.findMany({
    where: { blockerId: userId, blockedId: { in: ids } },
    select: { blockedId: true },
  });
  return new Set(blocks.map((block) => block.blockedId));
}

/**
 * The conversations (of those given) where "Seen" is hidden: read receipts show only when
 * both people have them on, so turning them off also hides other people's from you.
 */
export async function receiptsOffIn(
  prisma: PrismaService,
  conversationIds: readonly string[],
): Promise<Set<string>> {
  const ids = [...new Set(conversationIds)];
  if (ids.length === 0) return new Set();
  const members = await prisma.conversationMember.findMany({
    where: { conversationId: { in: ids }, user: { showReadReceipts: false } },
    select: { conversationId: true },
  });
  return new Set(members.map((member) => member.conversationId));
}
