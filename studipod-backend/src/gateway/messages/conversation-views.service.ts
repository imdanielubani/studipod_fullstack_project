import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import { isDirect, otherMember } from '../../modules/conversations/conversation-pair';
import { groupmatesOf } from '../../modules/groups/group-membership';
import { groupInitials, ROLE_TO_API } from '../../modules/groups/group-rules';
import type { GroupRole } from '../../modules/groups/groups.constants';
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
  ConversationKind,
  DeliveryStatus,
} from '../../modules/messaging/messaging.constants';
import { ModerationCasesService } from '../../modules/moderation/moderation-cases.service';
import { cityOf, initialsOf, professionOf } from '../partners/partner-views';
import { blockedByMeIn, receiptsOffIn, type MessageSenderView } from './message-views';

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

/** A study group's chat as its member sees it in the list. */
export interface ConversationGroupView {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  readonly memberCount: number;
  /** This person's role in the group. */
  readonly myRole: GroupRole;
  /** Suspended: read-only until StudiPod restores it. */
  readonly status: 'active' | 'suspended';
}

export interface ConversationView {
  readonly id: string;
  readonly kind: ConversationKind;
  /** The other person of a one-to-one conversation; null for a study group's chat. */
  readonly partner: MessagePersonView | null;
  /** The study group of a group chat; null for one-to-one conversations. */
  readonly group: ConversationGroupView | null;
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
    /** It carries a Feed post or reel ("Shared a post" when its text is empty). */
    readonly isSharedPost: boolean;
    /** It carries a candidate's profile ("Shared a profile" when its text is empty). */
    readonly isSharedProfile: boolean;
    /**
     * It replies to a study partner's story: "Replied to your story: <text>" for the story's
     * owner, "You replied to their story" for the person who replied.
     */
    readonly isStoryReply: boolean;
    /** Who sent it, in a study group's chat; null in one-to-one conversations. */
    readonly sender: MessageSenderView | null;
    /**
     * In a study group's chat: this person blocked the sender (one direction only). False in
     * one-to-one conversations and on their own messages.
     */
    readonly senderBlockedByYou: boolean;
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
  /** Null for a study group's chat (see `groupId`). */
  readonly userAId: string | null;
  readonly userBId: string | null;
  /** The study group whose chat this is; null for one-to-one conversations. */
  readonly groupId: string | null;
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
  readonly sharedPostId: string | null;
  readonly sharedProfileId: string | null;
  readonly storyId: string | null;
}

type DirectRow = ConversationRow & { readonly userAId: string; readonly userBId: string };

/**
 * The conversation list as one person sees it: the other person (or the study group), the
 * last message, unread counts, mute and archive, and whether (and why not) they can write.
 * A message request the person deleted is left out.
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
    const direct = rows.filter(isDirect);
    const groups = rows.filter((row) => !isDirect(row) && row.groupId !== null);
    const [directViews, groupViews] = await Promise.all([
      this.directViews(userId, direct, now),
      this.groupViews(userId, groups, now),
    ]);
    const byId = new Map([...directViews, ...groupViews].map((view) => [view.id, view]));
    return rows.flatMap((row) => {
      const view = byId.get(row.id);
      return view ? [view] : [];
    });
  }

  private async directViews(
    userId: string,
    rows: readonly DirectRow[],
    now: Date,
  ): Promise<ConversationView[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const others = [...new Set(rows.map((row) => otherMember(row, userId)))];
    const [
      catalogue,
      members,
      people,
      myMembers,
      partnerships,
      blocks,
      restriction,
      receiptsOff,
      groupmates,
    ] = await Promise.all([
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
      groupmatesOf(this.prisma, userId),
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
                isAllowed:
                  policy !== undefined && acceptsRequests(policy, groupmates.has(partnerId)),
              },
      });
      const { user, answers } = member;
      const updatedAt = row.lastMessageAt ?? since ?? row.createdAt;
      return [
        {
          id: row.id,
          kind: 'direct' as const,
          group: null,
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
                isSharedPost: !last.removedAt && !last.deletedAt && last.sharedPostId !== null,
                isSharedProfile:
                  !last.removedAt && !last.deletedAt && last.sharedProfileId !== null,
                isStoryReply: !last.removedAt && !last.deletedAt && last.storyId !== null,
                sender: null,
                senderBlockedByYou: false,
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

  /**
   * Study group chats: the group (name, members, this person's role, suspended or not), the
   * last message with its sender, unread counts, mute and archive. Their own messages show
   * "sent" only (no delivered or seen in groups). A suspended group is read-only.
   */
  private async groupViews(
    userId: string,
    rows: readonly ConversationRow[],
    now: Date,
  ): Promise<ConversationView[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const groupIds = rows.flatMap((row) => (row.groupId ? [row.groupId] : []));
    const [groups, myMembers, restriction, lastMessages, unread] = await Promise.all([
      this.prisma.studyGroup.findMany({
        where: { id: { in: groupIds }, status: { not: 'DELETED' } },
        select: {
          id: true,
          name: true,
          status: true,
          _count: { select: { members: true } },
          members: { where: { userId }, select: { role: true } },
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
      this.cases.activeRestriction(userId, now),
      this.lastMessages(userId, ids),
      this.unreadCounts(userId, ids),
    ]);
    const groupOf = new Map(groups.map((group) => [group.id, group]));
    const mine = new Map<string, MemberRow>(myMembers.map((m) => [m.conversationId, m]));
    const lastSenders = [...lastMessages.values()].flatMap((last) => {
      const row = rows.find((candidate) => candidate.id === last.conversationId);
      return row?.groupId ? [{ groupId: row.groupId, userId: last.senderId }] : [];
    });
    const [senders, blockedByMe] = await Promise.all([
      this.senders(lastSenders),
      blockedByMeIn(
        this.prisma,
        userId,
        lastSenders.map((pair) => pair.userId),
      ),
    ]);
    return rows.flatMap((row): ConversationView[] => {
      const group = row.groupId ? groupOf.get(row.groupId) : undefined;
      const state = mine.get(row.id);
      const role = group?.members[0]?.role;
      // Not (or no longer) a member, or the group was deleted: not shown.
      if (!group || !state || !role) return [];
      const last = lastMessages.get(row.id) ?? null;
      const isSuspended = group.status === 'SUSPENDED';
      const reason: CantMessageReason | null = restriction
        ? 'restricted'
        : isSuspended
          ? 'groupSuspended'
          : null;
      return [
        {
          id: row.id,
          kind: 'group',
          partner: null,
          group: {
            id: group.id,
            name: group.name,
            initials: groupInitials(group.name),
            memberCount: group._count.members,
            myRole: ROLE_TO_API[role],
            status: isSuspended ? 'suspended' : 'active',
          },
          lastMessage: last
            ? {
                id: last.id,
                text: last.removedAt || last.deletedAt ? null : last.body,
                at: last.createdAt.toISOString(),
                fromMe: last.senderId === userId,
                status: last.senderId === userId ? 'sent' : null,
                isDeleted: last.removedAt === null && last.deletedAt !== null,
                attachment:
                  last.removedAt || last.deletedAt || !last.attachmentKind
                    ? null
                    : fileSummary({
                        kind: last.attachmentKind,
                        fileName: last.attachmentName ?? '',
                      }),
                isSharedPost: !last.removedAt && !last.deletedAt && last.sharedPostId !== null,
                isSharedProfile:
                  !last.removedAt && !last.deletedAt && last.sharedProfileId !== null,
                isStoryReply: !last.removedAt && !last.deletedAt && last.storyId !== null,
                sender: senders.get(`${group.id}:${last.senderId}`) ?? null,
                senderBlockedByYou: last.senderId !== userId && blockedByMe.has(last.senderId),
              }
            : null,
          unreadCount: unread.get(row.id) ?? 0,
          isMarkedUnread: state.markedUnread,
          isMuted: Boolean(state.mutedAt),
          isArchived: Boolean(state.archivedAt),
          isNewPartner: false,
          canMessage: reason === null,
          cantMessageReason: reason,
          request: null,
          updatedAt: (row.lastMessageAt ?? row.createdAt).toISOString(),
        },
      ];
    });
  }

  /** Senders of group messages with their role in that group, keyed "groupId:userId". */
  private async senders(
    pairs: readonly { groupId: string; userId: string }[],
  ): Promise<Map<string, MessageSenderView>> {
    if (pairs.length === 0) return new Map();
    const userIds = [...new Set(pairs.map((pair) => pair.userId))];
    const groupIds = [...new Set(pairs.map((pair) => pair.groupId))];
    const [people, roles] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, firstName: true, lastName: true, photoKey: true },
      }),
      this.prisma.groupMember.findMany({
        where: { groupId: { in: groupIds }, userId: { in: userIds } },
        select: { groupId: true, userId: true, role: true },
      }),
    ]);
    const personOf = new Map(people.map((person) => [person.id, person]));
    const roleOf = new Map(roles.map((r) => [`${r.groupId}:${r.userId}`, ROLE_TO_API[r.role]]));
    const views = new Map<string, MessageSenderView>();
    for (const pair of pairs) {
      const person = personOf.get(pair.userId);
      if (!person) continue;
      const key = `${pair.groupId}:${pair.userId}`;
      views.set(key, {
        id: person.id,
        fullName: fullName(person),
        firstName: person.firstName.trim(),
        initials: initialsOf(person),
        avatarUrl: this.storage.publicUrlOrNull(person.photoKey),
        role: roleOf.get(key) ?? null,
      });
    }
    return views;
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
        shared_post_id: string | null;
        shared_profile_id: string | null;
        story_id: string | null;
      }[]
    >`
      SELECT DISTINCT ON (m.conversation_id)
        m.id, m.conversation_id, m.sender_id, m.body, m.created_at, m.delivered_at, m.seen_at,
        m.removed_at, m.deleted_at, a.kind AS attachment_kind, a.file_name AS attachment_name,
        m.shared_post_id, m.shared_profile_id, m.story_id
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
          sharedPostId: row.shared_post_id,
          sharedProfileId: row.shared_profile_id,
          storyId: row.story_id,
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
