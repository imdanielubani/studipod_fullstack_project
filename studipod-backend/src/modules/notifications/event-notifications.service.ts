import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsProducer } from '../../queues/producers/notifications.producer';
import type { NotificationKey } from './notification-catalogue';
import { NOTIFICATION_RULES as RULES } from './notifications.constants';
import { NotificationsService } from './notifications.service';

type GroupNoticeKey = Extract<
  NotificationKey,
  | 'group.removed'
  | 'group.made-moderator'
  | 'group.no-longer-moderator'
  | 'group.made-owner'
  | 'group.deleted'
>;

/** A comment or reply someone added to a post or reel. */
export interface FeedCommentAdded {
  readonly postId: string;
  readonly commentId: string;
  readonly authorId: string;
  /** The comment they replied to, or null for a comment on the post itself. */
  readonly repliedToId: string | null;
}

export interface Reaction {
  readonly conversationId: string;
  readonly messageId: string;
  readonly reactorId: string;
  readonly emoji: string;
}

/** People per expiry reminder sweep query. */
const SWEEP_BATCH = 500;

/**
 * Notices about what people do to each other (see `event-notification-catalogue.ts`): study
 * group membership, reactions, a partner waiting in the room, partner requests about to
 * expire, and likes, comments and replies in the Feed (and likes on comments). In-app rows here, push and email through the worker (preferences, quiet hours and
 * the account checks apply there). Nothing goes to someone who isn't active, and nothing that
 * names another person goes between people who blocked each other. Never throws.
 */
@Injectable()
export class EventNotifications {
  private readonly logger = new Logger(EventNotifications.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly producer: NotificationsProducer,
  ) {}

  // Study groups

  /**
   * A membership change for one person: removed, made or unmade a moderator, made the owner.
   * The words never name who did it, so blocks don't matter here.
   */
  async groupMemberChanged(change: {
    readonly key: GroupNoticeKey;
    readonly groupId: string;
    readonly userId: string;
    readonly actorId: string | null;
  }): Promise<void> {
    await this.safely(change.key, async () => {
      if (change.userId === change.actorId) return;
      await this.tell(change.userId, change.key, { groupId: change.groupId });
    });
  }

  /** The group was deleted by its owner or StudiPod: every other member hears it. */
  async groupDeleted(
    groupId: string,
    memberIds: readonly string[],
    actorId: string | null,
  ): Promise<void> {
    await this.safely('group.deleted', async () => {
      for (const userId of new Set(memberIds)) {
        if (userId === actorId) continue;
        await this.tell(userId, 'group.deleted', { groupId });
      }
    });
  }

  /**
   * Someone joined (or accepted an invitation): the owner and moderators hear it, one notice
   * per group that gathers everyone who joins while it is unread, and one push per hour.
   */
  async groupMemberJoined(groupId: string, joinerId: string): Promise<void> {
    await this.safely('group.member-joined', async () => {
      const leads = await this.prisma.groupMember.findMany({
        where: {
          groupId,
          userId: { not: joinerId },
          role: { in: ['OWNER', 'MODERATOR'] },
          user: { status: 'ACTIVE' },
        },
        select: { userId: true },
      });
      const blocked = await this.blockedWith(
        joinerId,
        leads.map((lead) => lead.userId),
      );
      for (const { userId } of leads) {
        if (blocked.has(userId)) continue;
        const ref = { groupId, actorId: joinerId };
        const notice = await this.notifications.grouped(
          userId,
          'group.member-joined',
          groupId,
          ref,
        );
        if (notice?.isNew) {
          await this.producer.deliver({ notificationKey: 'group.member-joined', userId, ref });
        }
      }
    });
  }

  // Messages

  /**
   * Someone reacted to a message: its sender hears it, grouped per message (one push per
   * message per hour). Never for their own reaction, a removed or deleted message, someone
   * who left the conversation, or between people who blocked each other. Muted conversations
   * get the in-app notice only.
   */
  async messageReacted(reaction: Reaction): Promise<void> {
    await this.safely('message.reaction', async () => {
      const { conversationId, messageId, reactorId, emoji } = reaction;
      const message = await this.prisma.message.findUnique({
        where: { id: messageId },
        select: {
          senderId: true,
          removedAt: true,
          deletedAt: true,
          sender: { select: { status: true } },
        },
      });
      if (!message || message.removedAt || message.deletedAt) return;
      const senderId = message.senderId;
      if (senderId === reactorId || message.sender.status !== 'ACTIVE') return;
      const member = await this.prisma.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId, userId: senderId } },
        select: { mutedAt: true },
      });
      if (!member) return;
      if ((await this.blockedWith(reactorId, [senderId])).size > 0) return;
      const ref = { conversationId, messageId, actorId: reactorId, reaction: emoji };
      const notice = await this.notifications.grouped(senderId, 'message.reaction', messageId, ref);
      if (!notice?.isNew || member.mutedAt) return;
      await this.producer.deliver({
        notificationKey: 'message.reaction',
        userId: senderId,
        ref: { conversationId, messageId, actorId: reactorId, reaction: emoji },
      });
    });
  }

  // Sessions (the worker)

  /**
   * A participant joined the room: everyone else booked in who hasn't joined by now (2
   * minutes after the start, or after their join when later) hears that they are waiting.
   * Once per session and person (`waiting_notice_at`), only while the session runs.
   */
  async partnerWaiting(sessionId: string, joinerId: string, now = new Date()): Promise<number> {
    let told = 0;
    await this.safely('session.partner-waiting', async () => {
      const session = await this.prisma.studySession.findUnique({
        where: { id: sessionId },
        select: {
          status: true,
          endsAt: true,
          participants: {
            select: { userId: true, response: true, leftAt: true, roomJoinedAt: true },
          },
        },
      });
      if (!session || session.status !== 'CONFIRMED' || session.endsAt <= now) return;
      const present = session.participants.filter((p) => p.response === 'ACCEPTED' && !p.leftAt);
      const joiner = present.find((p) => p.userId === joinerId);
      if (!joiner?.roomJoinedAt) return;
      const absent = present.filter((p) => p.userId !== joinerId && p.roomJoinedAt === null);
      const blocked = await this.blockedWith(
        joinerId,
        absent.map((p) => p.userId),
      );
      for (const { userId } of absent) {
        if (blocked.has(userId)) continue;
        // Claimed once: two joins (or a retried job) never tell them twice.
        const { count } = await this.prisma.studySessionParticipant.updateMany({
          where: { sessionId, userId, roomJoinedAt: null, waitingNoticeAt: null },
          data: { waitingNoticeAt: now },
        });
        if (count === 0) continue;
        if (await this.tell(userId, 'session.partner-waiting', { sessionId, actorId: joinerId })) {
          told += 1;
        }
      }
    });
    return told;
  }

  // Partner requests (the worker)

  /**
   * Hourly: pending requests that expire within 24 hours and are at least 12 hours old remind
   * their recipient once (`expiry_reminded_at`). Not between people who blocked each other,
   * and not when either account isn't active.
   */
  async requestsExpiring(now = new Date()): Promise<{ reminded: number }> {
    let reminded = 0;
    await this.safely('partner.request-expiring', async () => {
      const until = new Date(now.getTime() + RULES.requestExpiryReminderMs);
      const sentBefore = new Date(now.getTime() - RULES.requestExpiryMinAgeMs);
      for (;;) {
        const rows = await this.prisma.connectionRequest.findMany({
          where: {
            status: 'PENDING',
            expiryRemindedAt: null,
            expiresAt: { gt: now, lte: until },
            createdAt: { lte: sentBefore },
          },
          orderBy: { expiresAt: 'asc' },
          take: SWEEP_BATCH,
          select: {
            id: true,
            senderId: true,
            recipientId: true,
            sender: { select: { status: true } },
          },
        });
        for (const row of rows) {
          // Claimed first, so the next sweep never picks it again, even when skipped below.
          const { count } = await this.prisma.connectionRequest.updateMany({
            where: { id: row.id, status: 'PENDING', expiryRemindedAt: null },
            data: { expiryRemindedAt: now },
          });
          if (count === 0 || row.sender.status !== 'ACTIVE') continue;
          if ((await this.blockedWith(row.senderId, [row.recipientId])).size > 0) continue;
          const ref = { requestId: row.id, actorId: row.senderId };
          if (await this.tell(row.recipientId, 'partner.request-expiring', ref)) reminded += 1;
        }
        if (rows.length < SWEEP_BATCH) return;
      }
    });
    return { reminded };
  }

  // Helpers

  /** In-app now and the other channels through the worker, to an active person only. */
  // Feed

  /**
   * An administrator acted on the feed: the author hears what happened to their post, reel,
   * comment or photo, or to their posting, and people who reported it hear the outcome. Only
   * active accounts are told. The ref holds ids only (a Feed Activity entry or a pause).
   */
  async feedNotice(
    key: Extract<NotificationKey, `feed.${string}`>,
    userIds: readonly string[],
    ref: Readonly<Record<string, string>>,
  ): Promise<void> {
    await this.safely(key, async () => {
      for (const userId of new Set(userIds)) await this.tell(userId, key, ref);
    });
  }

  /**
   * Someone liked a post or reel: its author hears it, grouped per post (one push per post per
   * hour). Each person counts once: liking again after an unlike never tells the author twice,
   * even once the notice was read. Never for your own like, an author who isn't active, or
   * between people who blocked each other. Unliking leaves the notice as it is.
   */
  async feedLiked(postId: string, likerId: string): Promise<void> {
    await this.safely('feed.like', async () => {
      const post = await this.prisma.feedPost.findUnique({
        where: { id: postId },
        select: { authorId: true, kind: true, author: { select: { status: true } } },
      });
      if (!post || post.author.status !== 'ACTIVE') return;
      const ref = { postId, actorId: likerId, feedKind: feedKindOf(post.kind) };
      await this.likedOnce('feed.like', post.authorId, postId, ref);
    });
  }

  /**
   * Someone liked a comment or reply: its author hears it, grouped per comment (one push per
   * comment per hour), with the same rules as likes on a post: each person once, never your
   * own like, an author who isn't active, or between people who blocked each other.
   */
  async feedCommentLiked(commentId: string, likerId: string): Promise<void> {
    await this.safely('feed.comment-like', async () => {
      const comment = await this.prisma.feedComment.findUnique({
        where: { id: commentId },
        select: {
          authorId: true,
          postId: true,
          author: { select: { status: true } },
          post: { select: { kind: true } },
        },
      });
      if (!comment || comment.author.status !== 'ACTIVE') return;
      const ref = {
        postId: comment.postId,
        commentId,
        actorId: likerId,
        feedKind: feedKindOf(comment.post.kind),
      };
      await this.likedOnce('feed.comment-like', comment.authorId, commentId, ref);
    });
  }

  /** A grouped like notice on `threadKey`, once per person, never to yourself or across blocks. */
  private async likedOnce(
    key: 'feed.like' | 'feed.comment-like',
    authorId: string,
    threadKey: string,
    ref: Readonly<Record<string, string>> & { readonly actorId: string },
  ): Promise<void> {
    const likerId = ref.actorId;
    if (authorId === likerId) return;
    if ((await this.blockedWith(likerId, [authorId])).size > 0) return;
    const already = await this.prisma.notification.findFirst({
      where: {
        userId: authorId,
        type: key,
        threadKey,
        data: { path: ['actorIds'], string_contains: likerId },
      },
      select: { id: true },
    });
    if (already) return;
    const notice = await this.notifications.grouped(authorId, key, threadKey, ref);
    if (notice?.isNew) {
      await this.producer.deliver({ notificationKey: key, userId: authorId, ref });
    }
  }

  /**
   * Someone commented on a post or reel, or replied to a comment. The author of the comment
   * they replied to hears `feed.reply`; the post's author hears `feed.comment` unless they
   * already heard the reply, so nobody gets two notices for one comment. Never the person who
   * wrote it, and never between people who blocked each other.
   */
  async feedCommented(comment: FeedCommentAdded): Promise<void> {
    await this.safely('feed.comment', async () => {
      const { postId, commentId, authorId, repliedToId } = comment;
      const post = await this.prisma.feedPost.findUnique({
        where: { id: postId },
        select: { authorId: true, kind: true },
      });
      if (!post) return;
      const recipients = new Map<string, 'feed.reply' | 'feed.comment'>();
      if (repliedToId) {
        const parent = await this.prisma.feedComment.findUnique({
          where: { id: repliedToId },
          select: { authorId: true },
        });
        if (parent && parent.authorId !== authorId) recipients.set(parent.authorId, 'feed.reply');
      }
      if (post.authorId !== authorId && !recipients.has(post.authorId)) {
        recipients.set(post.authorId, 'feed.comment');
      }
      const blocked = await this.blockedWith(authorId, [...recipients.keys()]);
      const ref = { postId, commentId, actorId: authorId, feedKind: feedKindOf(post.kind) };
      for (const [userId, key] of recipients) {
        if (!blocked.has(userId)) await this.tell(userId, key, ref);
      }
    });
  }

  private async tell(
    userId: string,
    key: NotificationKey,
    ref: Readonly<Record<string, string>>,
  ): Promise<boolean> {
    const person = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true },
    });
    if (person?.status !== 'ACTIVE') return false;
    await this.notifications.create(userId, key, { ...ref });
    await this.producer.deliver({ notificationKey: key, userId, ref });
    return true;
  }

  /** Who among `others` blocked `userId` or was blocked by them. */
  private async blockedWith(userId: string, others: readonly string[]): Promise<Set<string>> {
    if (others.length === 0) return new Set();
    const rows = await this.prisma.userBlock.findMany({
      where: {
        OR: [
          { blockerId: userId, blockedId: { in: [...others] } },
          { blockedId: userId, blockerId: { in: [...others] } },
        ],
      },
      select: { blockerId: true, blockedId: true },
    });
    return new Set(rows.map((row) => (row.blockerId === userId ? row.blockedId : row.blockerId)));
  }

  private async safely(label: string, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error: unknown) {
      this.logger.error(
        `Notifying "${label}" failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}

/** "post" or "reel": kept on the notice so its link opens the right page. */
function feedKindOf(kind: string): 'post' | 'reel' {
  return kind === 'REEL' ? 'reel' : 'post';
}
