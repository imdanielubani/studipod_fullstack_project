import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import { otherMember } from '../../modules/conversations/conversation-pair';
import { MatchingPoolService, fullName } from '../../modules/matching/matching-pool.service';
import {
  fileSummary,
  type FileSummaryView,
} from '../../modules/messaging/message-attachment-views';
import { acceptsRequests } from '../../modules/messaging/message-policy';
import {
  MessagePresenceService,
  type PresenceView,
} from '../../modules/messaging/message-presence.service';
import {
  cantMessageReason,
  deliveryStatus,
  requestState,
} from '../../modules/messaging/message-rules';
import type {
  CantMessageReason,
  DeliveryStatus,
} from '../../modules/messaging/messaging.constants';
import { ModerationCasesService } from '../../modules/moderation/moderation-cases.service';
import { cityOf, initialsOf, professionOf } from '../partners/partner-views';
import { receiptsOffIn } from './message-views';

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
    /** The file it carries (its text is empty when sent without a caption). */
    readonly attachment: FileSummaryView | null;
  } | null;
  readonly unreadCount: number;
  readonly isMarkedUnread: boolean;
  readonly isMuted: boolean;
  readonly isArchived: boolean;
  readonly isNewPartner: boolean;
  readonly canMessage: boolean;
  readonly cantMessageReason: CantMessageReason | null;
  /**
   * A message request waiting for an answer: `fromMe` when this person sent it (it stays
   * waiting for them even if the other person deleted it). Null for partners and accepted
   * requests.
   */
  readonly request: { readonly fromMe: boolean } | null;
  readonly updatedAt: string;
}

export interface ConversationRow {
  readonly id: string;
  readonly userAId: string;
  readonly userBId: string;
  readonly createdAt: Date;
  readonly lastMessageAt: Date | null;
  readonly requesterId: string | null;
  readonly requestedAt: Date | null;
  readonly acceptedAt: Date | null;
  readonly declinedAt: Date | null;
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
  readonly attachmentKind: string | null;
  readonly attachmentName: string | null;
}

/**
 * The conversation list as one person sees it: the other person, the last message, unread
 * counts, mute and archive, and whether (and why not) they can write. A message request
 * the person deleted is left out.
 */
@Injectable()
export class ConversationViewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pool: MatchingPoolService,
    private readonly catalogue: CatalogueStore,
    private readonly storage: ObjectStorage,
    private readonly cases: ModerationCasesService,
    private readonly presence: MessagePresenceService,
  ) {}

  async views(
    userId: string,
    rows: readonly ConversationRow[],
    now: Date,
  ): Promise<ConversationView[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const others = [...new Set(rows.map((row) => otherMember(row, userId)))];
    const [catalogue, members, people, myMembers, partnerships, blocks, restriction, receiptsOff] =
      await Promise.all([
        this.catalogue.snapshot(),
        this.pool.members(others),
        this.prisma.user.findMany({
          where: { id: { in: others } },
          select: {
            id: true,
            status: true,
            showOnlineStatus: true,
            lastSeenAt: true,
            whoCanMessage: true,
          },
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
        receiptsOffIn(this.prisma, ids),
      ]);
    const memberOf = new Map(members.map((m) => [m.user.id, m]));
    const statusOf = new Map(people.map((p) => [p.id, p.status]));
    const policyOf = new Map(people.map((p) => [p.id, p.whoCanMessage]));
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
      const request = requestState(row, userId, since !== undefined);
      // A request this person deleted is gone for them.
      if (request === 'declined') return [];
      const policy = policyOf.get(partnerId);
      const reason = cantMessageReason({
        restricted: restriction !== null,
        blockedEitherWay: blockedWith.has(partnerId),
        partnerActive: statusOf.get(partnerId) === 'ACTIVE',
        connected: since !== undefined || row.acceptedAt !== null,
        request:
          request === null
            ? null
            : {
                fromMe: request === 'sent',
                isSent: row.requestedAt !== null,
                isAllowed: policy !== undefined && acceptsRequests(policy),
              },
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
            // Strangers don't see each other's online status while a request waits.
            presence: request === null ? (presence.get(partnerId) ?? null) : null,
          },
          lastMessage: last
            ? {
                id: last.id,
                text: last.removedAt || last.deletedAt ? null : last.body,
                at: last.createdAt.toISOString(),
                fromMe: last.senderId === userId,
                status:
                  last.senderId === userId
                    ? deliveryStatus(receiptsOff.has(row.id) ? { ...last, seenAt: null } : last)
                    : null,
                isDeleted: last.removedAt === null && last.deletedAt !== null,
                attachment:
                  last.removedAt || last.deletedAt || !last.attachmentKind
                    ? null
                    : fileSummary({
                        kind: last.attachmentKind,
                        fileName: last.attachmentName ?? '',
                      }),
              }
            : null,
          unreadCount: unread.get(row.id) ?? 0,
          isMarkedUnread: state?.markedUnread ?? false,
          isMuted: Boolean(state?.mutedAt),
          isArchived: Boolean(state?.archivedAt),
          isNewPartner: since !== undefined && row.lastMessageAt === null,
          canMessage: reason === null,
          cantMessageReason: reason,
          request: request === null ? null : { fromMe: request === 'sent' },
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
        attachment_kind: string | null;
        attachment_name: string | null;
      }[]
    >`
      SELECT DISTINCT ON (m.conversation_id)
        m.id, m.conversation_id, m.sender_id, m.body, m.created_at, m.delivered_at, m.seen_at,
        m.removed_at, m.deleted_at, a.kind AS attachment_kind, a.file_name AS attachment_name
      FROM messages m
      LEFT JOIN message_attachments a ON a.message_id = m.id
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
          attachmentKind: row.attachment_kind,
          attachmentName: row.attachment_name,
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
