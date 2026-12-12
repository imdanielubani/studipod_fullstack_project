import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import { conversationPair, otherMember } from '../../modules/conversations/conversation-pair';
import { MatchingPoolService, fullName } from '../../modules/matching/matching-pool.service';
import {
  MessagePresenceService,
  type PresenceView,
} from '../../modules/messaging/message-presence.service';
import { cantMessageReason, deliveryStatus } from '../../modules/messaging/message-rules';
import {
  MESSAGING_RULES as RULES,
  type CantMessageReason,
  type ConversationFilter,
  type DeliveryStatus,
} from '../../modules/messaging/messaging.constants';
import { ModerationCasesService } from '../../modules/moderation/moderation-cases.service';
import { NotificationEvents } from '../../modules/notifications/notification-events.service';
import { RealtimePublisher } from '../../websocket/realtime-publisher';
import {
  MESSAGE_REPORT_REASONS,
  type ReportReason,
} from '../../modules/moderation/moderation.constants';
import { blockIn } from '../partners/partner-connections.service';
import { cityOf, initialsOf, professionOf } from '../partners/partner-views';
import type {
  MessagesQueryDto,
  ReportMessagesDto,
  UpdateConversationDto,
} from './dto/messages.dto';
import { messageViews, type MessageView } from './message-views';
import {
  conversationNotFound,
  invalidField,
  messageNotFound,
  notAllowed,
  restricted,
  sendRateLimited,
} from './messages.errors';

export interface MessagePersonView {
  readonly id: string;
  readonly fullName: string;
  readonly firstName: string;
  readonly initials: string;
  readonly avatarUrl: string | null;
  readonly profession: string | null;
  readonly city: string | null;
  /** Null when either person hides their online status, or one blocked the other. */
  readonly presence: PresenceView | null;
}

export interface ConversationView {
  readonly id: string;
  readonly partner: MessagePersonView;
  readonly lastMessage: {
    readonly id: string;
    readonly text: string | null;
    readonly at: string;
    readonly fromMe: boolean;
    readonly status: DeliveryStatus | null;
    /** Deleted for everyone by the sender (the text is null). */
    readonly isDeleted: boolean;
  } | null;
  readonly unreadCount: number;
  readonly isMarkedUnread: boolean;
  readonly isMuted: boolean;
  readonly isArchived: boolean;
  readonly isNewPartner: boolean;
  readonly canMessage: boolean;
  readonly cantMessageReason: CantMessageReason | null;
  readonly updatedAt: string;
}

export interface ConversationListView {
  readonly items: ConversationView[];
  readonly unreadTotal: number;
  readonly restriction: { readonly until: string } | null;
}

export type { MessageView } from './message-views';

export interface ConversationRow {
  readonly id: string;
  readonly userAId: string;
  readonly userBId: string;
  readonly createdAt: Date;
  readonly lastMessageAt: Date | null;
}

interface MemberRow {
  readonly conversationId: string;
  readonly lastReadAt: Date | null;
  readonly markedUnread: boolean;
  readonly mutedAt: Date | null;
  readonly archivedAt: Date | null;
}

interface LastMessageRow {
  readonly id: string;
  readonly conversationId: string;
  readonly senderId: string;
  readonly body: string;
  readonly createdAt: Date;
  readonly deliveredAt: Date | null;
  readonly seenAt: Date | null;
  readonly removedAt: Date | null;
  readonly deletedAt: Date | null;
}

const CONVERSATION_FIELDS = {
  id: true,
  userAId: true,
  userBId: true,
  createdAt: true,
  lastMessageAt: true,
} as const;

/**
 * Webapp Messages: one-to-one conversations between partners. Former partners stay readable;
 * only connected, unblocked partners with active accounts can write.
 */
@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pool: MatchingPoolService,
    private readonly catalogue: CatalogueStore,
    private readonly storage: ObjectStorage,
    private readonly cases: ModerationCasesService,
    private readonly events: NotificationEvents,
    private readonly presence: MessagePresenceService,
    private readonly realtime: RealtimePublisher,
  ) {}

  async presenceSettings(userId: string): Promise<{ showOnline: boolean }> {
    return { showOnline: await this.presence.showsOnline(userId) };
  }

  /** Shows or hides this person's online status; everyone they talk to reloads theirs. */
  async setPresenceSettings(userId: string, showOnline: boolean): Promise<{ showOnline: boolean }> {
    await this.presence.setShowsOnline(userId, showOnline);
    const audience = await this.presence.audience(userId);
    this.realtime.presenceUpdated([userId, ...audience], userId);
    return { showOnline };
  }

  async list(userId: string, filter: ConversationFilter = 'all'): Promise<ConversationListView> {
    const now = new Date();
    const partnerConversations = await this.ensurePartnerConversations(userId);
    const rows = await this.prisma.conversation.findMany({
      where: {
        OR: [{ userAId: userId }, { userBId: userId }],
        AND: {
          OR: [{ lastMessageAt: { not: null } }, { id: { in: partnerConversations } }],
        },
      },
      select: CONVERSATION_FIELDS,
    });
    await this.markDelivered(
      userId,
      rows.map((row) => row.id),
      now,
    );
    const views = await this.views(userId, rows, now);
    const unreadTotal = views.filter((view) => !view.isArchived && isUnread(view)).length;
    const items = views
      .filter((view) => matchesFilter(view, filter))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const restriction = await this.cases.activeRestriction(userId, now);
    return {
      items,
      unreadTotal,
      restriction: restriction ? { until: restriction.until.toISOString() } : null,
    };
  }

  /** The shell badge: conversations with unread messages or marked unread, not archived. */
  async unread(userId: string): Promise<{ count: number }> {
    const rows = await this.prisma.$queryRaw<{ count: bigint }[]>`
      SELECT count(*) AS count
      FROM conversation_members cm
      WHERE cm.user_id = ${userId}::uuid
        AND cm.archived_at IS NULL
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

  /** Gets or opens the conversation with a connected partner. */
  async start(userId: string, partnerId: string): Promise<ConversationView> {
    if (partnerId === userId) {
      throw invalidField('partnerId', 'self', 'You can’t message yourself.');
    }
    const [partnership, blocked] = await Promise.all([
      this.pool.activePartnership(userId, partnerId),
      this.pool.blockedEitherWay(userId, partnerId),
    ]);
    if (!partnership || blocked) throw notAllowed('You can only message your partners.');
    const id = await this.openConversation(userId, partnerId);
    return this.one(userId, id);
  }

  async one(userId: string, conversationId: string): Promise<ConversationView> {
    const row = await this.member(userId, conversationId);
    const now = new Date();
    await this.markDelivered(userId, [row.id], now);
    const [view] = await this.views(userId, [row], now);
    if (!view) throw conversationNotFound();
    return view;
  }

  async messages(
    userId: string,
    conversationId: string,
    query: MessagesQueryDto,
  ): Promise<{ items: MessageView[]; hasMore: boolean }> {
    await this.member(userId, conversationId);
    const limit = query.limit ?? RULES.defaultPageSize;
    let cursor: { createdAt: Date; id: string } | null = null;
    if (query.before) {
      cursor = await this.prisma.message.findFirst({
        where: { id: query.before, conversationId },
        select: { createdAt: true, id: true },
      });
      if (!cursor) throw messageNotFound();
    }
    await this.markDelivered(userId, [conversationId], new Date());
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
    const items = await messageViews(this.prisma, rows.slice(0, limit).reverse(), userId);
    return { items, hasMore };
  }

  /** `replyToId`: a message in this conversation that wasn't removed or deleted. */
  async send(
    userId: string,
    conversationId: string,
    text: string,
    replyToId?: string,
  ): Promise<MessageView> {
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
    const partnerId = otherMember(row, userId);
    const reason = await this.writeCheck(userId, partnerId, now);
    if (reason) throw notAllowed();
    const body = text.trim();
    if (body.length === 0 || body.length > RULES.textMax) {
      throw invalidField('text', 'length', 'Write a message of up to 2000 characters.');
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
    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          conversationId,
          senderId: userId,
          body,
          createdAt: now,
          replyToId: replyToId ?? null,
        },
      });
      await tx.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: now } });
      // Archived chats stay archived; the sender has read everything up to their own message.
      await tx.conversationMember.update({
        where: { conversationId_userId: { conversationId, userId } },
        data: { lastReadAt: now },
      });
      return created;
    });
    await this.events.messageSent({
      conversationId,
      messageId: message.id,
      senderId: userId,
      recipientId: partnerId,
    });
    const [view] = await messageViews(this.prisma, [message], userId);
    if (!view) throw messageNotFound();
    return view;
  }

  /** Marks the other person's messages seen and clears "marked unread". */
  async read(userId: string, conversationId: string): Promise<void> {
    const row = await this.member(userId, conversationId);
    const now = new Date();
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
    await this.events.conversationRead(userId, conversationId, otherMember(row, userId));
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
    const partnerId = otherMember(row, userId);
    const messageIds = [...new Set(body.messageIds ?? [])];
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
    await this.prisma.$transaction(async (tx) => {
      await this.cases.fileCandidateReport(tx, {
        reporterId: userId,
        reportedId: partnerId,
        reason: body.reason,
        details: body.details ?? null,
        source: 'messages',
        messageIds,
      });
      if (body.alsoBlock) await blockIn(tx, userId, partnerId, 'messages');
    });
    await this.events.moderationChanged();
    if (body.alsoBlock) await this.events.blockChanged(userId, partnerId);
  }

  // Helpers

  /** The conversation, when this person is in it (404 otherwise). */
  async member(userId: string, conversationId: string): Promise<ConversationRow> {
    const row = await this.prisma.conversation.findFirst({
      where: {
        id: conversationId,
        OR: [{ userAId: userId }, { userBId: userId }],
      },
      select: CONVERSATION_FIELDS,
    });
    if (!row) throw conversationNotFound();
    await this.prisma.conversationMember.createMany({
      data: [{ conversationId: row.id, userId }],
      skipDuplicates: true,
    });
    return row;
  }

  private async openConversation(userId: string, partnerId: string): Promise<string> {
    const [userAId, userBId] = conversationPair(userId, partnerId);
    const conversation = await this.prisma.conversation.upsert({
      where: { userAId_userBId: { userAId, userBId } },
      create: { userAId, userBId },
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
      select: { id: true, userAId: true, userBId: true },
    });
    await this.prisma.conversationMember.createMany({
      data: conversations.flatMap((c) => [
        { conversationId: c.id, userId: c.userAId },
        { conversationId: c.id, userId: c.userBId },
      ]),
      skipDuplicates: true,
    });
    return conversations.map((c) => c.id);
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

  /** Why this person can't write to the other now; null when they can. */
  async writeCheck(
    userId: string,
    partnerId: string,
    now: Date,
  ): Promise<CantMessageReason | null> {
    const [partnership, blocked, partner, restriction] = await Promise.all([
      this.pool.activePartnership(userId, partnerId),
      this.pool.blockedEitherWay(userId, partnerId),
      this.prisma.user.findUnique({ where: { id: partnerId }, select: { status: true } }),
      this.cases.activeRestriction(userId, now),
    ]);
    return cantMessageReason({
      restricted: restriction !== null,
      blockedEitherWay: blocked,
      partnerActive: partner?.status === 'ACTIVE',
      connected: partnership !== null,
    });
  }

  private async views(
    userId: string,
    rows: readonly ConversationRow[],
    now: Date,
  ): Promise<ConversationView[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const others = [...new Set(rows.map((row) => otherMember(row, userId)))];
    const [catalogue, members, people, myMembers, partnerships, blocks, restriction] =
      await Promise.all([
        this.catalogue.snapshot(),
        this.pool.members(others),
        this.prisma.user.findMany({
          where: { id: { in: others } },
          select: { id: true, status: true, showOnlineStatus: true, lastSeenAt: true },
        }),
        this.prisma.conversationMember.findMany({
          where: { conversationId: { in: ids }, userId },
          select: {
            conversationId: true,
            lastReadAt: true,
            markedUnread: true,
            mutedAt: true,
            archivedAt: true,
          },
        }),
        this.prisma.partnership.findMany({
          where: { endedAt: null, OR: [{ userAId: userId }, { userBId: userId }] },
          select: { userAId: true, userBId: true, createdAt: true },
        }),
        this.prisma.userBlock.findMany({
          where: {
            OR: [
              { blockerId: userId, blockedId: { in: others } },
              { blockedId: userId, blockerId: { in: others } },
            ],
          },
          select: { blockerId: true, blockedId: true },
        }),
        this.cases.activeRestriction(userId, now),
      ]);
    const memberOf = new Map(members.map((m) => [m.user.id, m]));
    const statusOf = new Map(people.map((p) => [p.id, p.status]));
    const mine = new Map<string, MemberRow>(myMembers.map((m) => [m.conversationId, m]));
    const partnerSince = new Map(
      partnerships.map((p) => [p.userAId === userId ? p.userBId : p.userAId, p.createdAt]),
    );
    const blockedWith = new Set(
      blocks.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId)),
    );
    const [lastMessages, unread, presence] = await Promise.all([
      this.lastMessages(userId, ids),
      this.unreadCounts(userId, ids),
      this.presence.viewsFor(userId, people, blockedWith),
    ]);

    return rows.flatMap((row) => {
      const partnerId = otherMember(row, userId);
      const member = memberOf.get(partnerId);
      if (!member) return [];
      const state = mine.get(row.id);
      const last = lastMessages.get(row.id) ?? null;
      const since = partnerSince.get(partnerId);
      const reason = cantMessageReason({
        restricted: restriction !== null,
        blockedEitherWay: blockedWith.has(partnerId),
        partnerActive: statusOf.get(partnerId) === 'ACTIVE',
        connected: since !== undefined,
      });
      const { user, answers } = member;
      const updatedAt = row.lastMessageAt ?? since ?? row.createdAt;
      return [
        {
          id: row.id,
          partner: {
            id: user.id,
            fullName: fullName(user),
            firstName: user.firstName.trim(),
            initials: initialsOf(user),
            avatarUrl: this.storage.publicUrlOrNull(user.photoKey),
            profession: professionOf(answers, catalogue) || null,
            city: cityOf(answers, catalogue) || null,
            presence: presence.get(partnerId) ?? null,
          },
          lastMessage: last
            ? {
                id: last.id,
                text: last.removedAt || last.deletedAt ? null : last.body,
                at: last.createdAt.toISOString(),
                fromMe: last.senderId === userId,
                status: last.senderId === userId ? deliveryStatus(last) : null,
                isDeleted: last.removedAt === null && last.deletedAt !== null,
              }
            : null,
          unreadCount: unread.get(row.id) ?? 0,
          isMarkedUnread: state?.markedUnread ?? false,
          isMuted: Boolean(state?.mutedAt),
          isArchived: Boolean(state?.archivedAt),
          isNewPartner: since !== undefined && row.lastMessageAt === null,
          canMessage: reason === null,
          cantMessageReason: reason,
          updatedAt: updatedAt.toISOString(),
        },
      ];
    });
  }

  /** The newest message each conversation shows this person (their hidden ones skipped). */
  private async lastMessages(
    userId: string,
    ids: readonly string[],
  ): Promise<Map<string, LastMessageRow>> {
    const rows = await this.prisma.$queryRaw<
      {
        id: string;
        conversation_id: string;
        sender_id: string;
        body: string;
        created_at: Date;
        delivered_at: Date | null;
        seen_at: Date | null;
        removed_at: Date | null;
        deleted_at: Date | null;
      }[]
    >`
      SELECT DISTINCT ON (m.conversation_id)
        m.id, m.conversation_id, m.sender_id, m.body, m.created_at, m.delivered_at, m.seen_at,
        m.removed_at, m.deleted_at
      FROM messages m
      WHERE m.conversation_id = ANY(${[...ids]}::uuid[])
        AND NOT EXISTS (
          SELECT 1 FROM message_hides h WHERE h.message_id = m.id AND h.user_id = ${userId}::uuid
        )
      ORDER BY m.conversation_id, m.created_at DESC, m.id DESC`;
    return new Map(
      rows.map((row) => [
        row.conversation_id,
        {
          id: row.id,
          conversationId: row.conversation_id,
          senderId: row.sender_id,
          body: row.body,
          createdAt: row.created_at,
          deliveredAt: row.delivered_at,
          seenAt: row.seen_at,
          removedAt: row.removed_at,
          deletedAt: row.deleted_at,
        },
      ]),
    );
  }

  private async unreadCounts(userId: string, ids: readonly string[]): Promise<Map<string, number>> {
    const rows = await this.prisma.$queryRaw<{ conversation_id: string; count: bigint }[]>`
      SELECT m.conversation_id, count(*) AS count
      FROM messages m
      JOIN conversation_members cm
        ON cm.conversation_id = m.conversation_id AND cm.user_id = ${userId}::uuid
      WHERE m.conversation_id = ANY(${[...ids]}::uuid[])
        AND m.sender_id <> ${userId}::uuid
        AND (cm.last_read_at IS NULL OR m.created_at > cm.last_read_at)
        AND NOT EXISTS (
          SELECT 1 FROM message_hides h WHERE h.message_id = m.id AND h.user_id = ${userId}::uuid
        )
      GROUP BY m.conversation_id`;
    return new Map(rows.map((row) => [row.conversation_id, Number(row.count)]));
  }
}

function isUnread(view: ConversationView): boolean {
  return view.unreadCount > 0 || view.isMarkedUnread;
}

function matchesFilter(view: ConversationView, filter: ConversationFilter): boolean {
  if (filter === 'archived') return view.isArchived;
  if (filter === 'unread') return isUnread(view);
  return !view.isArchived;
}
