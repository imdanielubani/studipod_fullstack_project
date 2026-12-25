import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AdminAlerts } from '../../modules/admin/bell/admin-alerts.service';
import { MessagePolicy } from '../../database/prisma/generated/client';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import {
  conversationPair,
  isDirect,
  otherMember,
} from '../../modules/conversations/conversation-pair';
import { sharesActiveGroup } from '../../modules/groups/group-membership';
import { MatchingPoolService } from '../../modules/matching/matching-pool.service';
import { MessagePresenceService } from '../../modules/messaging/message-presence.service';
import {
  cantMessageReason,
  requestState,
  type RequestState,
} from '../../modules/messaging/message-rules';
import {
  MESSAGING_RULES as RULES,
  type CantMessageReason,
  type ConversationFilter,
  type MessagePolicyValue,
} from '../../modules/messaging/messaging.constants';
import {
  cleanFileName,
  type ProcessedAttachment,
} from '../../modules/file-storage/message-attachment';
import {
  acceptsRequests,
  POLICY_FROM_API,
  POLICY_TO_API,
} from '../../modules/messaging/message-policy';
import { ModerationCasesService } from '../../modules/moderation/moderation-cases.service';
import { mentionTargets } from '../../modules/messaging/message-mentions';
import { NotificationEvents } from '../../modules/notifications/notification-events.service';
import { RealtimePublisher } from '../../websocket/realtime-publisher';
import {
  MESSAGE_REPORT_REASONS,
  type ReportReason,
} from '../../modules/moderation/moderation.constants';
import {
  ConversationViewsService,
  type ConversationRow,
  type ConversationView,
} from './conversation-views.service';
import { blockIn } from '../partners/partner-connections.service';
import type {
  MessagesQueryDto,
  ReportMessagesDto,
  UpdateConversationDto,
} from './dto/messages.dto';
import { shareablePost } from '../feed/feed-shared-posts';
import { shareableProfile } from '../feed/feed-shared-profiles';
import { repliableStory } from '../feed/feed-story-replies';
import { messageViews, receiptsOffIn, type MessageView } from './message-views';
import {
  conversationNotFound,
  fileNotAllowed,
  filesUnavailable,
  invalidField,
  messageNotFound,
  noRequest,
  notAllowed,
  requestLimited,
  restricted,
  sendRateLimited,
} from './messages.errors';

export interface ConversationListView {
  readonly items: ConversationView[];
  /** Conversations with unread messages, not archived; message requests never count. */
  readonly unreadTotal: number;
  /** Message requests waiting for this person's answer. */
  readonly requestsCount: number;
  readonly restriction: { readonly until: string } | null;
}

/** Settings › Privacy: online status and who can message you. */
export interface MessagingSettingsView {
  readonly showOnline: boolean;
  readonly readReceipts: boolean;
  readonly whoCanMessage: MessagePolicyValue;
}

/** A file ready to send: checked, cleaned and named. */
export interface OutgoingFile {
  readonly file: ProcessedAttachment;
  readonly fileName: string | undefined;
}

/**
 * A Feed post or a candidate's profile sent to the chat as a card (at most one), or the study
 * partner's story the message replies to.
 */
export interface SharedTarget {
  readonly postId?: string;
  readonly profileId?: string;
  readonly storyId?: string;
}

/** A reply to a partner's story: the message, and the conversation it went to. */
export interface StoryReplyResult {
  readonly conversationId: string;
  readonly message: MessageView;
}

export { acceptsRequests } from '../../modules/messaging/message-policy';

export type { MessageView } from './message-views';
export type {
  ConversationRow,
  ConversationView,
  MessagePersonView,
} from './conversation-views.service';

/** A one-to-one conversation (both people set). */
type DirectRow = ConversationRow & { readonly userAId: string; readonly userBId: string };

/** Why someone can't write, and the request between them as they see it. */
interface WriteState {
  readonly reason: CantMessageReason | null;
  readonly request: RequestState;
}

const CONVERSATION_FIELDS = {
  id: true,
  userAId: true,
  userBId: true,
  groupId: true,
  createdAt: true,
  lastMessageAt: true,
  requesterId: true,
  requestedAt: true,
  acceptedAt: true,
  declinedAt: true,
} as const;

/**
 * Webapp Messages: one-to-one conversations between partners, and message requests from
 * people who aren't partners (one message, then the other person accepts or deletes it).
 * Former partners stay readable; only connected (or accepted), unblocked people with active
 * accounts can write.
 */
@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pool: MatchingPoolService,
    private readonly storage: ObjectStorage,
    private readonly cases: ModerationCasesService,
    private readonly events: NotificationEvents,
    private readonly presence: MessagePresenceService,
    private readonly realtime: RealtimePublisher,
    private readonly conversationViews: ConversationViewsService,
    private readonly alerts: AdminAlerts,
  ) {}

  async settings(userId: string): Promise<MessagingSettingsView> {
    const [showOnline, user] = await Promise.all([
      this.presence.showsOnline(userId),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { whoCanMessage: true, showReadReceipts: true },
      }),
    ]);
    return {
      showOnline,
      readReceipts: user?.showReadReceipts ?? true,
      whoCanMessage: POLICY_TO_API[user?.whoCanMessage ?? MessagePolicy.EVERYONE],
    };
  }

  /**
   * Online status and read receipts (everyone they talk to reloads their conversations) and
   * who can message them (requests already sent stay; new ones follow the setting).
   */
  async updateSettings(
    userId: string,
    changes: {
      readonly showOnline?: boolean;
      readonly readReceipts?: boolean;
      readonly whoCanMessage?: MessagePolicyValue;
    },
  ): Promise<MessagingSettingsView> {
    if (changes.whoCanMessage !== undefined || changes.readReceipts !== undefined) {
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          ...(changes.whoCanMessage !== undefined
            ? { whoCanMessage: POLICY_FROM_API[changes.whoCanMessage] }
            : {}),
          ...(changes.readReceipts !== undefined ? { showReadReceipts: changes.readReceipts } : {}),
        },
      });
    }
    if (changes.showOnline !== undefined) {
      await this.presence.setShowsOnline(userId, changes.showOnline);
    }
    if (changes.showOnline !== undefined || changes.readReceipts !== undefined) {
      const audience = await this.presence.audience(userId);
      this.realtime.presenceUpdated([userId, ...audience], userId);
    }
    return this.settings(userId);
  }

  async list(userId: string, filter: ConversationFilter = 'all'): Promise<ConversationListView> {
    const now = new Date();
    const partnerConversations = await this.ensurePartnerConversations(userId);
    const rows = await this.prisma.conversation.findMany({
      where: {
        OR: [
          {
            OR: [{ userAId: userId }, { userBId: userId }],
            AND: {
              OR: [
                { lastMessageAt: { not: null } },
                { id: { in: partnerConversations } },
                { acceptedAt: { not: null } },
                // A request this person opened and hasn't sent yet: they are writing it.
                { requesterId: userId, requestedAt: null, acceptedAt: null },
              ],
            },
          },
          // The chats of the study groups they are in (always listed, even before a message).
          GROUP_CHAT_OF(userId),
        ],
      },
      select: CONVERSATION_FIELDS,
    });
    const views = await this.conversationViews.views(userId, rows, now);
    // A request's messages aren't marked delivered: its sender gets no ticks.
    await this.markDelivered(
      userId,
      views
        .filter((view) => view.kind === 'direct' && !isReceivedRequest(view))
        .map((view) => view.id),
      now,
    );
    const unreadTotal = views.filter(
      (view) => !view.isArchived && !isReceivedRequest(view) && isUnread(view),
    ).length;
    const requestsCount = views.filter(isReceivedRequest).length;
    const items = views
      .filter((view) => matchesFilter(view, filter))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const restriction = await this.cases.activeRestriction(userId, now);
    return {
      items,
      unreadTotal,
      requestsCount,
      restriction: restriction ? { until: restriction.until.toISOString() } : null,
    };
  }

  /**
   * The shell badge: conversations with unread messages or marked unread, not archived.
   * Message requests sent to this person don't count (they show under Requests).
   */
  async unread(userId: string): Promise<{ count: number }> {
    const rows = await this.prisma.$queryRaw<{ count: bigint }[]>`
      SELECT count(*) AS count
      FROM conversation_members cm
      JOIN conversations c ON c.id = cm.conversation_id
      WHERE cm.user_id = ${userId}::uuid
        AND cm.archived_at IS NULL
        AND NOT (
          c.requester_id IS NOT NULL
          AND c.requester_id <> ${userId}::uuid
          AND c.requested_at IS NOT NULL
          AND c.accepted_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM partnerships p
            WHERE p.user_a_id = c.user_a_id AND p.user_b_id = c.user_b_id AND p.ended_at IS NULL
          )
        )
        AND (
          cm.marked_unread
          OR EXISTS (
            SELECT 1 FROM messages m
            WHERE m.conversation_id = cm.conversation_id
              AND m.sender_id <> ${userId}::uuid
              AND (cm.last_read_at IS NULL OR m.created_at > cm.last_read_at)
              AND NOT EXISTS (
                SELECT 1 FROM message_hides h WHERE h.message_id = m.id AND h.user_id = ${userId}::uuid
              )
          )
        )`;
    return { count: Number(rows[0]?.count ?? 0) };
  }

  /**
   * Gets or opens the conversation with someone. With a partner it is a normal conversation;
   * with anyone else it is a message request, if their "Who can message you" allows it (one
   * message, sent next, then they accept or delete it). Up to 10 requests in 24 hours.
   */
  async start(userId: string, otherId: string): Promise<ConversationView> {
    if (otherId === userId) {
      throw invalidField('partnerId', 'self', 'You can’t message yourself.');
    }
    const now = new Date();
    const [partnership, blocked, other] = await Promise.all([
      this.pool.activePartnership(userId, otherId),
      this.pool.blockedEitherWay(userId, otherId),
      this.prisma.user.findUnique({
        where: { id: otherId },
        select: { status: true, whoCanMessage: true },
      }),
    ]);
    if (!other || other.status !== 'ACTIVE' || blocked) throw notAllowed();
    if (partnership) return this.one(userId, await this.openConversation(userId, otherId));
    const [userAId, userBId] = conversationPair(userId, otherId);
    const existing = await this.prisma.conversation.findUnique({
      where: { userAId_userBId: { userAId, userBId } },
      select: CONVERSATION_FIELDS,
    });
    if (existing && isDirect(existing)) {
      return this.one(userId, await this.reopen(userId, existing, other.whoCanMessage, now));
    }
    if (!(await this.acceptsRequestFrom(userId, otherId, other.whoCanMessage))) {
      throw notAllowed(PARTNERS_ONLY);
    }
    await this.checkRequestLimit(userId, now);
    return this.one(userId, await this.openConversation(userId, otherId, userId));
  }

  /** Request: accept. They become able to write to each other (without becoming partners). */
  async acceptRequest(userId: string, conversationId: string): Promise<ConversationView> {
    const row = await this.directMember(userId, conversationId);
    const requesterId = await this.receivedRequestFrom(userId, row);
    const { count } = await this.prisma.conversation.updateMany({
      where: { id: row.id, acceptedAt: null },
      data: { acceptedAt: new Date(), declinedAt: null },
    });
    if (count === 0) throw noRequest();
    this.events.conversationChanged(userId, row.id);
    this.events.conversationChanged(requesterId, row.id);
    return this.one(userId, row.id);
  }

  /**
   * Request: delete (and optionally block). It disappears for this person; the person who
   * sent it isn't told and still sees it waiting.
   */
  async declineRequest(userId: string, conversationId: string, alsoBlock: boolean): Promise<void> {
    const row = await this.directMember(userId, conversationId);
    const requesterId = await this.receivedRequestFrom(userId, row);
    const now = new Date();
    const alert = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.conversation.updateMany({
        where: { id: row.id, acceptedAt: null, declinedAt: null },
        data: { declinedAt: now },
      });
      // Accepted meanwhile (another tab): nothing to delete, and no block.
      if (count === 0) throw noRequest();
      // Read, so no "unread message" email follows.
      await tx.conversationMember.updateMany({
        where: { conversationId: row.id, userId },
        data: { lastReadAt: now, markedUnread: false },
      });
      return alsoBlock
        ? blockIn(tx, this.cases, userId, requesterId, 'messages', {
            context: 'messageRequest',
            conversationId: row.id,
          })
        : null;
    });
    await this.events.readWithoutReceipt(userId, row.id);
    if (alsoBlock) await this.events.blockChanged(userId, requesterId);
    if (alert) await this.events.moderationChanged();
    if (alert) await this.alerts.moderationReported(alert.caseId, 'block');
  }

  async one(userId: string, conversationId: string): Promise<ConversationView> {
    const row = await this.member(userId, conversationId);
    const now = new Date();
    const [view] = await this.conversationViews.views(userId, [row], now);
    if (!view) throw conversationNotFound();
    if (view.kind === 'direct' && !isReceivedRequest(view)) {
      await this.markDelivered(userId, [row.id], now);
    }
    return view;
  }

  async messages(
    userId: string,
    conversationId: string,
    query: MessagesQueryDto,
  ): Promise<{ items: MessageView[]; hasMore: boolean }> {
    const row = await this.member(userId, conversationId);
    const limit = query.limit ?? RULES.defaultPageSize;
    let cursor: { createdAt: Date; id: string } | null = null;
    if (query.before) {
      cursor = await this.prisma.message.findFirst({
        where: { id: query.before, conversationId },
        select: { createdAt: true, id: true },
      });
      if (!cursor) throw messageNotFound();
    }
    // Study groups have no delivered ticks.
    if (isDirect(row) && !(await this.receivesRequest(userId, row))) {
      await this.markDelivered(userId, [conversationId], new Date());
    }
    const rows = await this.prisma.message.findMany({
      where: {
        conversationId,
        hides: { none: { userId } },
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = rows.length > limit;
    const items = await messageViews(
      this.prisma,
      this.storage,
      rows.slice(0, limit).reverse(),
      userId,
    );
    return { items, hasMore };
  }

  /**
   * Sends text, or a file with an optional caption. `replyToId`: a message in this
   * conversation that wasn't removed or deleted. A message request's one message is text only.
   */
  async send(
    userId: string,
    conversationId: string,
    text: string,
    replyToId?: string,
    outgoing?: OutgoingFile,
    mentions?: readonly string[],
    shared: SharedTarget = {},
  ): Promise<MessageView> {
    const { postId: sharedPostId, profileId: sharedProfileId, storyId } = shared;
    const isSharing = Boolean(sharedPostId || sharedProfileId);
    const row = await this.member(userId, conversationId);
    const now = new Date();
    const restriction = await this.cases.activeRestriction(userId, now);
    if (restriction) throw restricted(restriction.until);
    const since = new Date(now.getTime() - RULES.minuteMs);
    const recent = await this.prisma.message.findMany({
      where: { senderId: userId, createdAt: { gt: since } },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
      take: RULES.sendPerMinute,
    });
    if (recent.length >= RULES.sendPerMinute) {
      const oldest = recent[0]?.createdAt ?? now;
      throw sendRateLimited(new Date(oldest.getTime() + RULES.minuteMs));
    }
    const { reason, request } = await this.writeState(userId, row, now);
    if (reason) throw notAllowed(notAllowedMessage(reason, request));
    // Allowed with a request waiting: this is the request's one message.
    const isRequest = request === 'sent';
    if (isRequest) {
      if (outgoing) throw fileNotAllowed();
      await this.checkRequestLimit(userId, now);
    }
    if (typeof text !== 'string') {
      throw invalidField('text', 'type', 'Write a message of up to 2000 characters.');
    }
    const body = text.trim();
    if (body.length > RULES.textMax || (body.length === 0 && !outgoing && !isSharing)) {
      throw invalidField(
        'text',
        'length',
        outgoing
          ? 'Write a caption of up to 2000 characters.'
          : 'Write a message of up to 2000 characters.',
      );
    }
    if (replyToId) {
      const quoted = await this.prisma.message.findFirst({
        where: { id: replyToId, conversationId, removedAt: null, deletedAt: null },
        select: { id: true },
      });
      if (!quoted) {
        throw invalidField('replyToId', 'unavailable', 'You can’t reply to this message.');
      }
    }
    if (sharedPostId && sharedProfileId) {
      throw invalidField('sharedProfileId', 'conflict', 'Send a post or a profile, not both.');
    }
    if (sharedPostId && !(await shareablePost(this.prisma, userId, sharedPostId))) {
      throw invalidField('sharedPostId', 'unavailable', 'This post can’t be shared.');
    }
    if (sharedProfileId && !(await shareableProfile(this.prisma, userId, sharedProfileId))) {
      throw invalidField('sharedProfileId', 'unavailable', 'This profile can’t be shared.');
    }
    if (storyId) await this.checkStoryReply(userId, row, storyId, isSharing || Boolean(outgoing));
    // Study group chats only: people named "@Full Name" who are in the group.
    const mentionIds = isDirect(row)
      ? []
      : await mentionTargets(this.prisma, conversationId, body, mentions, userId);
    const stored = outgoing ? await this.storeFile(conversationId, outgoing) : null;
    let message;
    try {
      message = await this.prisma.$transaction(async (tx) => {
        if (isRequest) {
          // One request at a time per sender, so parallel sends can't pass the daily limit.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`message-requests:${userId}`}))`;
          await this.checkRequestLimit(userId, now, tx);
          // Only once: a second request message (two tabs at once) is refused here.
          const { count } = await tx.conversation.updateMany({
            where: { id: conversationId, requesterId: userId, requestedAt: null, acceptedAt: null },
            data: { requestedAt: now, lastMessageAt: now },
          });
          if (count === 0) throw notAllowed(notAllowedMessage('requestPending', 'sent'));
        } else {
          await tx.conversation.update({
            where: { id: conversationId },
            data: { lastMessageAt: now },
          });
        }
        const created = await tx.message.create({
          data: {
            conversationId,
            senderId: userId,
            body,
            createdAt: now,
            replyToId: replyToId ?? null,
            sharedPostId: sharedPostId ?? null,
            sharedProfileId: sharedProfileId ?? null,
            storyId: storyId ?? null,
          },
        });
        if (stored) {
          await tx.messageAttachment.create({ data: { messageId: created.id, ...stored } });
        }
        if (mentionIds.length > 0) {
          await tx.messageMention.createMany({
            data: mentionIds.map((mentionedId) => ({ messageId: created.id, userId: mentionedId })),
          });
        }
        // Archived chats stay archived; the sender has read everything up to their own message.
        await tx.conversationMember.update({
          where: { conversationId_userId: { conversationId, userId } },
          data: { lastReadAt: now },
        });
        return created;
      });
    } catch (error: unknown) {
      // Nothing points at the file: remove it rather than keep it.
      if (stored) await this.storage.deletePrivateObjectSafely(stored.storageKey);
      throw error;
    }
    if (isDirect(row)) {
      await this.events.messageSent({
        conversationId,
        messageId: message.id,
        senderId: userId,
        recipientId: otherMember(row, userId),
        isRequest,
      });
    } else {
      await this.events.groupMessageSent({
        conversationId,
        messageId: message.id,
        senderId: userId,
        mentionedIds: mentionIds,
      });
    }
    const [view] = await messageViews(this.prisma, this.storage, [message], userId);
    if (!view) throw messageNotFound();
    return view;
  }

  /**
   * Replies to a study partner's story, like Instagram: a normal message in the one-to-one
   * conversation with the story's owner (opened if needed), carrying a preview of the story.
   * Only a live story the person may see now (a partner's, neither blocked); every rule of
   * starting a chat and sending a message applies.
   */
  async replyToStory(userId: string, storyId: string, text: string): Promise<StoryReplyResult> {
    const story = await repliableStory(this.prisma, userId, storyId);
    if (!story) throw storyUnavailable();
    if (story.ownerId === userId) {
      throw invalidField('storyId', 'own', 'You can’t reply to your own story.');
    }
    const conversation = await this.start(userId, story.ownerId);
    const message = await this.send(
      userId,
      conversation.id,
      text,
      undefined,
      undefined,
      undefined,
      { storyId },
    );
    return { conversationId: conversation.id, message };
  }

  /**
   * Marks the other person's messages seen and clears "marked unread". A message request is
   * only marked read for this person: its sender gets no ticks.
   */
  async read(userId: string, conversationId: string): Promise<void> {
    const row = await this.member(userId, conversationId);
    const now = new Date();
    // Message requests and study groups: only this person's own unread state changes.
    if (!isDirect(row) || (await this.receivesRequest(userId, row))) {
      await this.prisma.conversationMember.update({
        where: { conversationId_userId: { conversationId, userId } },
        data: { lastReadAt: now, markedUnread: false },
      });
      await this.events.readWithoutReceipt(userId, conversationId);
      return;
    }
    await this.prisma.$transaction([
      this.prisma.message.updateMany({
        where: { conversationId, senderId: { not: userId }, deliveredAt: null },
        data: { deliveredAt: now },
      }),
      this.prisma.message.updateMany({
        where: { conversationId, senderId: { not: userId }, seenAt: null },
        data: { seenAt: now },
      }),
      this.prisma.conversationMember.update({
        where: { conversationId_userId: { conversationId, userId } },
        data: { lastReadAt: now, markedUnread: false },
      }),
    ]);
    // With read receipts off (either person), the sender isn't told it was read.
    const receiptsOff = await receiptsOffIn(this.prisma, [conversationId]);
    if (receiptsOff.has(conversationId)) {
      await this.events.readWithoutReceipt(userId, conversationId);
    } else {
      await this.events.conversationRead(userId, conversationId, otherMember(row, userId));
    }
  }

  async update(
    userId: string,
    conversationId: string,
    body: UpdateConversationDto,
  ): Promise<ConversationView> {
    await this.member(userId, conversationId);
    const now = new Date();
    await this.prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: {
        ...(body.isMuted === undefined ? {} : { mutedAt: body.isMuted ? now : null }),
        ...(body.isArchived === undefined ? {} : { archivedAt: body.isArchived ? now : null }),
        ...(body.isMarkedUnread === undefined ? {} : { markedUnread: body.isMarkedUnread }),
      },
    });
    this.events.conversationChanged(userId, conversationId);
    return this.one(userId, conversationId);
  }

  /** Delete for me: hides the message for this person only. */
  async hide(userId: string, conversationId: string, messageId: string): Promise<void> {
    await this.member(userId, conversationId);
    const message = await this.prisma.message.findFirst({
      where: { id: messageId, conversationId },
      select: { id: true },
    });
    if (!message) throw messageNotFound();
    await this.prisma.messageHide.upsert({
      where: { messageId_userId: { messageId, userId } },
      create: { messageId, userId },
      update: {},
    });
    this.events.messageHidden(userId, conversationId, messageId);
  }

  /** Undo of Delete for me: the message shows for this person again. */
  async unhide(userId: string, conversationId: string, messageId: string): Promise<void> {
    await this.member(userId, conversationId);
    const message = await this.prisma.message.findFirst({
      where: { id: messageId, conversationId },
      select: { id: true },
    });
    if (!message) throw messageNotFound();
    await this.prisma.messageHide.deleteMany({ where: { messageId, userId } });
    this.events.messageHidden(userId, conversationId, messageId);
  }

  /** Confidential: opens or joins a Moderation case; the person never learns who reported. */
  async report(userId: string, body: ReportMessagesDto): Promise<void> {
    const row = await this.member(userId, body.conversationId);
    const messageIds = [...new Set(body.messageIds ?? [])];
    const partnerId = isDirect(row)
      ? otherMember(row, userId)
      : await this.groupSenderOf(userId, row.id, messageIds);
    if (
      messageIds.length > 0 &&
      !(MESSAGE_REPORT_REASONS as readonly ReportReason[]).includes(body.reason)
    ) {
      throw invalidField(
        'reason',
        'not-for-messages',
        'Choose spam, harassment, offensive or other.',
      );
    }
    if (body.reason === 'other' && !body.details) {
      throw invalidField('details', 'required', 'Tell us what happened.');
    }
    if (messageIds.length > 0) {
      const found = await this.prisma.message.count({
        where: { id: { in: messageIds }, conversationId: row.id, senderId: partnerId },
      });
      if (found !== messageIds.length) {
        throw invalidField('messageIds', 'not-theirs', 'You can only report their messages here.');
      }
    }
    const caseId = await this.prisma.$transaction(async (tx) => {
      const filed = await this.cases.fileCandidateReport(tx, {
        reporterId: userId,
        reportedId: partnerId,
        reason: body.reason,
        details: body.details ?? null,
        source: isDirect(row) ? 'messages' : 'groups',
        messageIds,
        groupId: row.groupId,
      });
      if (body.alsoBlock) {
        await blockIn(tx, this.cases, userId, partnerId, 'messages', {
          context: isDirect(row) ? 'conversation' : 'groupChat',
          conversationId: row.id,
          groupId: row.groupId,
          reportCaseId: filed,
        });
      }
      return filed;
    });
    await this.events.moderationChanged();
    await this.alerts.moderationReported(caseId);
    if (body.alsoBlock) await this.events.blockChanged(userId, partnerId);
  }

  // Helpers

  /**
   * The conversation, when this person is in it (404 otherwise). A study group's chat needs
   * a current membership of a group that wasn't deleted.
   */
  async member(userId: string, conversationId: string): Promise<ConversationRow> {
    const row = await this.prisma.conversation.findFirst({
      where: {
        id: conversationId,
        OR: [{ userAId: userId }, { userBId: userId }, GROUP_CHAT_OF(userId)],
      },
      select: CONVERSATION_FIELDS,
    });
    if (!row) throw conversationNotFound();
    if (!isDirect(row)) return row;
    // The other person sees nothing of a request until its message is sent, and a request
    // they deleted is gone for them (unless they became partners since).
    const isHidden =
      row.requesterId !== null &&
      row.requesterId !== userId &&
      row.acceptedAt === null &&
      (row.requestedAt === null || row.declinedAt !== null);
    if (isHidden && !(await this.pool.activePartnership(userId, otherMember(row, userId)))) {
      throw conversationNotFound();
    }
    await this.prisma.conversationMember.createMany({
      data: [{ conversationId: row.id, userId }],
      skipDuplicates: true,
    });
    return row;
  }

  /** A one-to-one conversation this person is in (404 for anything else). */
  private async directMember(userId: string, conversationId: string): Promise<DirectRow> {
    const row = await this.member(userId, conversationId);
    if (!isDirect(row)) throw noRequest();
    return row;
  }

  /**
   * Reporting in a study group: the messages (at least one) must all be from one other
   * member. That person is the one reported.
   */
  private async groupSenderOf(
    userId: string,
    conversationId: string,
    messageIds: readonly string[],
  ): Promise<string> {
    if (messageIds.length === 0) {
      throw invalidField('messageIds', 'required', 'Choose the messages you want to report.');
    }
    const rows = await this.prisma.message.findMany({
      where: { id: { in: [...messageIds] }, conversationId, senderId: { not: userId } },
      select: { senderId: true },
    });
    const senders = new Set(rows.map((row) => row.senderId));
    const [senderId] = [...senders];
    if (rows.length !== messageIds.length || senders.size !== 1 || !senderId) {
      throw invalidField(
        'messageIds',
        'one-sender',
        'Report messages from one person at a time, and not your own.',
      );
    }
    return senderId;
  }

  /** Whether `otherId`'s "Who can message you" admits a request from this person. */
  private async acceptsRequestFrom(
    userId: string,
    otherId: string,
    policy: MessagePolicy,
  ): Promise<boolean> {
    if (acceptsRequests(policy)) return true;
    if (policy !== MessagePolicy.PARTNERS_GROUPS) return false;
    return acceptsRequests(policy, await sharesActiveGroup(this.prisma, userId, otherId));
  }

  /** `requesterId`: set when it starts as a message request. */
  private async openConversation(
    userId: string,
    otherId: string,
    requesterId: string | null = null,
  ): Promise<string> {
    const [userAId, userBId] = conversationPair(userId, otherId);
    const conversation = await this.prisma.conversation.upsert({
      where: { userAId_userBId: { userAId, userBId } },
      create: { userAId, userBId, requesterId },
      update: {},
      select: { id: true },
    });
    await this.prisma.conversationMember.createMany({
      data: [
        { conversationId: conversation.id, userId: userAId },
        { conversationId: conversation.id, userId: userBId },
      ],
      skipDuplicates: true,
    });
    return conversation.id;
  }

  /**
   * Every current partner has a conversation, so new partners appear in the list.
   * Returns the ids of those conversations.
   */
  private async ensurePartnerConversations(userId: string): Promise<string[]> {
    const partnerships = await this.prisma.partnership.findMany({
      where: { endedAt: null, OR: [{ userAId: userId }, { userBId: userId }] },
      select: { userAId: true, userBId: true },
    });
    if (partnerships.length === 0) return [];
    await this.prisma.conversation.createMany({
      data: partnerships.map(({ userAId, userBId }) => ({ userAId, userBId })),
      skipDuplicates: true,
    });
    const conversations = await this.prisma.conversation.findMany({
      where: { OR: partnerships.map(({ userAId, userBId }) => ({ userAId, userBId })) },
      select: { id: true, userAId: true, userBId: true, groupId: true },
    });
    await this.prisma.conversationMember.createMany({
      data: conversations.filter(isDirect).flatMap((c) => [
        { conversationId: c.id, userId: c.userAId },
        { conversationId: c.id, userId: c.userBId },
      ]),
      skipDuplicates: true,
    });
    return conversations.map((c) => c.id);
  }

  /**
   * An earlier conversation with someone who isn't a partner now: a request waiting either
   * way stays as it is; writing to someone whose request you deleted accepts it after all;
   * former partners start a new request in the same conversation.
   */
  private async reopen(
    userId: string,
    row: DirectRow,
    policy: MessagePolicy,
    now: Date,
  ): Promise<string> {
    if (row.acceptedAt) return row.id;
    // They opened a request to this person but haven't sent it: both want to talk.
    if (row.requesterId && row.requesterId !== userId && row.requestedAt === null) {
      await this.prisma.conversation.updateMany({
        where: { id: row.id, requesterId: row.requesterId, requestedAt: null, acceptedAt: null },
        data: { acceptedAt: now },
      });
      this.events.conversationChanged(row.requesterId, row.id);
      return row.id;
    }
    const state = requestState(row, userId, false);
    if (state === 'sent' || state === 'received') return row.id;
    if (state === 'declined') {
      await this.prisma.conversation.update({
        where: { id: row.id },
        data: { acceptedAt: now, declinedAt: null },
      });
      this.events.conversationChanged(userId, row.id);
      this.events.conversationChanged(otherMember(row, userId), row.id);
      return row.id;
    }
    if (!(await this.acceptsRequestFrom(userId, otherMember(row, userId), policy))) {
      throw notAllowed(PARTNERS_ONLY);
    }
    await this.checkRequestLimit(userId, now);
    await this.prisma.conversation.updateMany({
      where: { id: row.id, acceptedAt: null, OR: [{ requesterId: null }, { requesterId: userId }] },
      data: { requesterId: userId, requestedAt: null, declinedAt: null },
    });
    return row.id;
  }

  /** 10 message requests in any 24 hours; `meta.retryAt` says when the next is allowed. */
  private async checkRequestLimit(
    userId: string,
    now: Date,
    db: Pick<PrismaService, 'conversation'> = this.prisma,
  ): Promise<void> {
    const recent = await db.conversation.findMany({
      where: { requesterId: userId, requestedAt: { gt: new Date(now.getTime() - RULES.dayMs) } },
      orderBy: { requestedAt: 'asc' },
      select: { requestedAt: true },
      take: RULES.requestsPerDay,
    });
    if (recent.length < RULES.requestsPerDay) return;
    const oldest = recent[0]?.requestedAt ?? now;
    throw requestLimited(new Date(oldest.getTime() + RULES.dayMs));
  }

  /** Whether this conversation is a request waiting for this person's answer. */
  private async receivesRequest(userId: string, row: DirectRow): Promise<boolean> {
    if (requestState(row, userId, false) !== 'received') return false;
    return !(await this.pool.activePartnership(userId, otherMember(row, userId)));
  }

  /** The person whose request waits for this person's answer (409 when none does). */
  private async receivedRequestFrom(userId: string, row: DirectRow): Promise<string> {
    if (!(await this.receivesRequest(userId, row)) || !row.requesterId) throw noRequest();
    return row.requesterId;
  }

  /** Puts the file in the private bucket; returns what its attachment row records. */
  /**
   * A story reply goes to the story's owner in their one-to-one conversation, as text only,
   * while the story is live and the sender may still see it.
   */
  private async checkStoryReply(
    userId: string,
    row: ConversationRow,
    storyId: string,
    withOther: boolean,
  ): Promise<void> {
    if (withOther) {
      throw invalidField('storyId', 'conflict', 'A story reply is text only.');
    }
    const story = await repliableStory(this.prisma, userId, storyId);
    if (!story) throw storyUnavailable();
    if (!isDirect(row) || story.ownerId !== otherMember(row, userId)) {
      throw invalidField('storyId', 'unavailable', 'You can only reply to their story here.');
    }
  }

  private async storeFile(conversationId: string, outgoing: OutgoingFile) {
    if (!this.storage.isPrivateConfigured()) throw filesUnavailable();
    const { file } = outgoing;
    const storageKey = `messages/${conversationId}/${randomUUID()}.${file.extension}`;
    await this.storage.putPrivateObject({
      key: storageKey,
      body: file.body,
      contentType: file.contentType,
    });
    return {
      storageKey,
      kind: file.kind,
      contentType: file.contentType,
      fileName: cleanFileName(outgoing.fileName, file),
      sizeBytes: file.body.length,
      width: file.width,
      height: file.height,
    };
  }

  /** The other person's messages reach "delivered" when this person's app loads them. */
  private async markDelivered(userId: string, ids: readonly string[], now: Date): Promise<void> {
    if (ids.length === 0) return;
    const waiting = await this.prisma.message.findMany({
      where: { conversationId: { in: [...ids] }, senderId: { not: userId }, deliveredAt: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, conversationId: true, senderId: true },
    });
    if (waiting.length === 0) return;
    await this.prisma.message.updateMany({
      where: { id: { in: waiting.map((message) => message.id) }, deliveredAt: null },
      data: { deliveredAt: now },
    });
    await this.events.messagesDelivered(waiting);
  }

  /** Before a file is read: a member who can write here now, and not a request's one message. */
  async checkCanSendFile(userId: string, conversationId: string): Promise<void> {
    const row = await this.member(userId, conversationId);
    const now = new Date();
    const restriction = await this.cases.activeRestriction(userId, now);
    if (restriction) throw restricted(restriction.until);
    const { reason, request } = await this.writeState(userId, row, now);
    if (reason) throw notAllowed(notAllowedMessage(reason, request));
    if (request === 'sent') throw fileNotAllowed();
  }

  /** Why this person can't write in this conversation now; null when they can. */
  async writeCheck(
    userId: string,
    row: ConversationRow,
    now: Date,
  ): Promise<CantMessageReason | null> {
    return (await this.writeState(userId, row, now)).reason;
  }

  private async writeState(userId: string, row: ConversationRow, now: Date): Promise<WriteState> {
    if (!isDirect(row))
      return { reason: await this.groupWriteReason(userId, row, now), request: null };
    const otherId = otherMember(row, userId);
    const [partnership, blocked, other, restriction] = await Promise.all([
      this.pool.activePartnership(userId, otherId),
      this.pool.blockedEitherWay(userId, otherId),
      this.prisma.user.findUnique({
        where: { id: otherId },
        select: { status: true, whoCanMessage: true },
      }),
      this.cases.activeRestriction(userId, now),
    ]);
    const isPartner = partnership !== null;
    const request = requestState(row, userId, isPartner);
    const reason = cantMessageReason({
      restricted: restriction !== null,
      blockedEitherWay: blocked,
      partnerActive: other?.status === 'ACTIVE',
      connected: isPartner || row.acceptedAt !== null,
      request:
        request === null
          ? null
          : {
              fromMe: request === 'sent',
              isSent: row.requestedAt !== null,
              isAllowed: other
                ? await this.acceptsRequestFrom(userId, otherId, other.whoCanMessage)
                : false,
            },
    });
    return { reason, request };
  }

  /**
   * Writing in a study group's chat: any member (membership was checked) of an active group,
   * unless Moderation restricted their messaging. A suspended group is read-only.
   */
  private async groupWriteReason(
    userId: string,
    row: ConversationRow,
    now: Date,
  ): Promise<CantMessageReason | null> {
    const [restriction, group] = await Promise.all([
      this.cases.activeRestriction(userId, now),
      row.groupId
        ? this.prisma.studyGroup.findUnique({
            where: { id: row.groupId },
            select: { status: true },
          })
        : null,
    ]);
    if (restriction) return 'restricted';
    if (group?.status !== 'ACTIVE') return 'groupSuspended';
    return null;
  }

  /** Everyone who sees this conversation: both people, or a group chat's members. */
  async audience(userId: string, row: ConversationRow): Promise<string[]> {
    if (isDirect(row)) return [userId, otherMember(row, userId)];
    const members = await this.prisma.conversationMember.findMany({
      where: { conversationId: row.id },
      select: { userId: true },
    });
    return [...new Set([userId, ...members.map((member) => member.userId)])];
  }
}

const PARTNERS_ONLY = 'This person only takes messages from their partners.';
const GROUP_SUSPENDED = 'This group is suspended. You can read it but not write in it.';

/** A study group chat this person is a member of (the group not deleted). */
const GROUP_CHAT_OF = (userId: string) => ({
  groupId: { not: null },
  members: { some: { userId } },
  group: { is: { status: { not: 'DELETED' as const } } },
});

function isUnread(view: ConversationView): boolean {
  return view.unreadCount > 0 || view.isMarkedUnread;
}

/** A message request waiting for this person's answer. */
function isReceivedRequest(view: ConversationView): boolean {
  return view.request !== null && !view.request.fromMe;
}

/** Requests sent to this person show only under Requests. */
function matchesFilter(view: ConversationView, filter: ConversationFilter): boolean {
  if (filter === 'requests') return isReceivedRequest(view);
  if (isReceivedRequest(view)) return false;
  if (filter === 'archived') return view.isArchived;
  if (filter === 'groups') return view.kind === 'group' && !view.isArchived;
  if (filter === 'unread') return isUnread(view);
  return !view.isArchived;
}

/** What a refused message says, for a request waiting either way. */
function notAllowedMessage(reason: CantMessageReason, request: RequestState): string | undefined {
  if (reason === 'groupSuspended') return GROUP_SUSPENDED;
  if (reason !== 'requestPending') return undefined;
  return request === 'sent'
    ? 'You can send more once they accept your message request.'
    : 'Accept the message request to reply.';
}

/** The same answer whether the story ran out, was removed, or was never theirs to see. */
function storyUnavailable() {
  return invalidField('storyId', 'unavailable', 'This story is no longer available.');
}
