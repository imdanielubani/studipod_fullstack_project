import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { FEEDBACK_RULES } from '../feedback/feedback.constants';
import { CalendarProducer } from '../../queues/producers/calendar.producer';
import { NotificationsProducer } from '../../queues/producers/notifications.producer';
import { ChatPresence } from '../../websocket/presence';
import { RealtimePublisher } from '../../websocket/realtime-publisher';
import type { NotificationKey } from './notification-catalogue';
import { NotificationSettingsStore } from './notification-settings.store';
import { NOTIFICATION_RULES as RULES } from './notifications.constants';
import { NotificationsService } from './notifications.service';
import { reminderTimes } from './reminder-rules';

export interface SentMessage {
  readonly conversationId: string;
  readonly messageId: string;
  readonly senderId: string;
  readonly recipientId: string;
  /**
   * The one message of a message request: it isn't marked delivered when the recipient is
   * online (its sender gets no ticks until it is accepted).
   */
  readonly isRequest?: boolean;
}

/** A message in a study group's chat. */
export interface SentGroupMessage {
  readonly conversationId: string;
  readonly messageId: string;
  readonly senderId: string;
  /** Members named with "@": they get `group.mention` instead, even in a muted group. */
  readonly mentionedIds?: readonly string[];
}

export type SessionNoticeKey = Extract<
  NotificationKey,
  | 'session.requested'
  | 'session.accepted'
  | 'session.declined'
  | 'session.moved'
  | 'session.cancelled'
>;

export interface SessionChange {
  /** The notice for `recipients`, or null when only the live update is needed. */
  readonly key: SessionNoticeKey | null;
  /** Who did it; null when StudiPod did. */
  readonly actorId: string | null;
  readonly recipients: readonly string[];
  /** Plan the reminders again (booked or moved), or take them back (cancelled). */
  readonly reminders?: 'schedule' | 'cancel';
  /** Take back only these people's reminders (they left a group session). */
  readonly cancelRemindersFor?: readonly string[];
}

const OPEN_CASE_STATUSES = ['SUBMITTED', 'UNDER_REVIEW', 'ESCALATED', 'DECIDED'] as const;
const MAX_CONVERSATIONS_TOUCHED = 200;

/**
 * What the rest of the API calls when something happens that people should hear about:
 * live updates over the sockets, in-app notifications, and push and email through the
 * worker. Every method catches and logs its own problems, so a notification can never make
 * the person's request fail.
 */
@Injectable()
export class NotificationEvents {
  private readonly logger = new Logger(NotificationEvents.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimePublisher,
    private readonly producer: NotificationsProducer,
    private readonly presence: ChatPresence,
    private readonly settings: NotificationSettingsStore,
    /** Connected calendars follow every session change (absent in some unit tests). */
    @Optional() private readonly calendars?: CalendarProducer,
  ) {}

  // Messages

  async messageSent(message: SentMessage): Promise<void> {
    await this.safely('message sent', async () => {
      const { conversationId, messageId, senderId, recipientId } = message;
      this.realtime.messageCreated([senderId, recipientId], { conversationId, messageId });
      if (!message.isRequest && (await this.presence.isOnline(recipientId))) {
        const { count } = await this.prisma.message.updateMany({
          where: { id: messageId, deliveredAt: null },
          data: { deliveredAt: new Date() },
        });
        if (count > 0) this.realtime.messageUpdated(senderId, { conversationId, messageId });
      }
      const member = await this.prisma.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId, userId: recipientId } },
        select: { mutedAt: true },
      });
      const notice = await this.notifications.messageReceived(recipientId, {
        conversationId,
        messageId,
        actorId: senderId,
      });
      // Muted conversations: the in-app notice only.
      if (member?.mutedAt) return;
      await this.producer.deliver({
        notificationKey: 'message.received',
        userId: recipientId,
        ref: { conversationId, messageId, actorId: senderId },
        channels: ['push'],
      });
      if (notice?.emailPlanned) return;
      const planned = await this.producer.messageEmail(
        { userId: recipientId, conversationId },
        RULES.messageEmailDelayMs,
      );
      if (planned && notice) await this.notifications.markEmailPlanned(notice.id);
    });
  }

  /**
   * A message in a study group's chat: every member's app loads it; the others (not the
   * sender, nobody who muted the group, nobody blocked either way with the sender) get one
   * in-app notice per group until they read it, and a push (their settings and quiet hours
   * apply in the worker). No email for group messages. People mentioned with "@" get
   * `group.mention` instead (its own notice per group), even when they muted the group.
   */
  async groupMessageSent(message: SentGroupMessage): Promise<void> {
    await this.safely('group message sent', async () => {
      const { conversationId, messageId, senderId } = message;
      const [conversation, members] = await Promise.all([
        this.prisma.conversation.findUnique({
          where: { id: conversationId },
          select: { groupId: true },
        }),
        this.prisma.conversationMember.findMany({
          where: { conversationId },
          select: { userId: true, mutedAt: true },
        }),
      ]);
      const groupId = conversation?.groupId;
      if (!groupId) return;
      this.realtime.messageCreated([senderId, ...members.map((member) => member.userId)], {
        conversationId,
        messageId,
      });
      const mentioned = new Set(message.mentionedIds ?? []);
      const others = members.filter(
        (m) => m.userId !== senderId && (m.mutedAt === null || mentioned.has(m.userId)),
      );
      if (others.length === 0) return;
      const blocks = await this.prisma.userBlock.findMany({
        where: {
          OR: [
            { blockerId: senderId, blockedId: { in: others.map((m) => m.userId) } },
            { blockedId: senderId, blockerId: { in: others.map((m) => m.userId) } },
          ],
        },
        select: { blockerId: true, blockedId: true },
      });
      const blocked = new Set(blocks.flatMap((b) => [b.blockerId, b.blockedId]));
      const ref = { conversationId, messageId, actorId: senderId, groupId };
      // In parallel: a group of 50 shouldn't wait on 49 notices in a row.
      await Promise.all(
        others
          .filter(({ userId }) => !blocked.has(userId))
          .map(async ({ userId }) => {
            const key = mentioned.has(userId) ? 'group.mention' : 'group.message';
            await this.notifications.messageReceived(userId, ref, key);
            await this.producer.deliver({ notificationKey: key, userId, ref, channels: ['push'] });
          }),
      );
    });
  }

  /** Someone was invited to a study group: an in-app notice and a push. */
  async groupInvited(invitation: {
    readonly inviteeId: string;
    readonly inviterId: string;
    readonly groupId: string;
    readonly invitationId: string;
  }): Promise<void> {
    await this.safely('group invited', async () => {
      const ref = {
        groupId: invitation.groupId,
        invitationId: invitation.invitationId,
        actorId: invitation.inviterId,
      };
      await this.notifications.create(invitation.inviteeId, 'group.invited', ref);
      await this.producer.deliver({
        notificationKey: 'group.invited',
        userId: invitation.inviteeId,
        ref,
      });
    });
  }

  /**
   * A study group was suspended or restored by StudiPod: every member hears it (in-app and
   * push), and their apps reload the group chat.
   */
  async groupStatusChanged(
    groupId: string,
    key: 'group.suspended' | 'group.restored',
  ): Promise<void> {
    await this.safely(key, async () => {
      const members = await this.prisma.groupMember.findMany({
        where: { groupId },
        select: { userId: true },
      });
      const conversation = await this.prisma.conversation.findUnique({
        where: { groupId },
        select: { id: true },
      });
      for (const { userId } of members) {
        if (conversation) {
          this.realtime.conversationUpdated(userId, { conversationId: conversation.id });
        }
        await this.notifications.create(userId, key, { groupId });
        await this.producer.deliver({ notificationKey: key, userId, ref: { groupId } });
      }
    });
  }

  /** Membership or the group itself changed: these people's apps reload the group chat. */
  groupChanged(userIds: readonly string[], conversationId: string | null): void {
    if (!conversationId) return;
    for (const userId of new Set(userIds)) {
      this.realtime.conversationUpdated(userId, { conversationId });
    }
  }

  /** The other person's app loaded these messages: their senders see the delivered tick. */
  async messagesDelivered(
    rows: readonly { id: string; conversationId: string; senderId: string }[],
  ): Promise<void> {
    await this.safely('messages delivered', () => {
      const latest = new Map<string, { id: string; senderId: string }>();
      for (const row of rows) latest.set(row.conversationId, row);
      for (const [conversationId, row] of latest) {
        this.realtime.messageUpdated(row.senderId, { conversationId, messageId: row.id });
      }
      return Promise.resolve();
    });
  }

  /** Read: the reader's other tabs update, the notice is read, the sender sees "seen". */
  async conversationRead(userId: string, conversationId: string, otherId: string): Promise<void> {
    await this.safely('conversation read', async () => {
      await this.notifications.readConversation(userId, conversationId);
      this.realtime.conversationUpdated(userId, { conversationId });
      const latest = await this.prisma.message.findFirst({
        where: { conversationId, senderId: otherId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true },
      });
      if (latest) this.realtime.messageUpdated(otherId, { conversationId, messageId: latest.id });
    });
  }

  /**
   * A message request read or deleted: its notice is read and this person's other tabs
   * update. Its sender isn't told.
   */
  async readWithoutReceipt(userId: string, conversationId: string): Promise<void> {
    await this.safely('request read', async () => {
      await this.notifications.readConversation(userId, conversationId);
      this.realtime.conversationUpdated(userId, { conversationId });
    });
  }

  /** Muted, archived or marked unread: only this person's other tabs and devices. */
  conversationChanged(userId: string, conversationId: string): void {
    this.realtime.conversationUpdated(userId, { conversationId });
  }

  /** Edited, deleted for everyone or reacted to: both people's apps load it again. */
  messageChanged(userIds: readonly string[], conversationId: string, messageId: string): void {
    for (const userId of new Set(userIds)) {
      this.realtime.messageUpdated(userId, { conversationId, messageId });
    }
  }

  /** Deleted for me: only this person. */
  messageHidden(userId: string, conversationId: string, messageId: string): void {
    this.realtime.messageUpdated(userId, { conversationId, messageId });
  }

  /** A block or unblock between two people changes whether they can write. */
  async blockChanged(userId: string, otherId: string): Promise<void> {
    await this.safely('block changed', async () => {
      const [userAId, userBId] = userId < otherId ? [userId, otherId] : [otherId, userId];
      const conversation = await this.prisma.conversation.findUnique({
        where: { userAId_userBId: { userAId, userBId } },
        select: { id: true },
      });
      if (!conversation) return;
      this.realtime.conversationUpdated(userId, { conversationId: conversation.id });
      this.realtime.conversationUpdated(otherId, { conversationId: conversation.id });
    });
  }

  // Partners

  /**
   * A partner request was sent (`partner.request-received` to the recipient) or accepted
   * (`partner.request-accepted` to the sender). In-app here, push and email through the
   * worker (preferences, quiet hours and the account checks apply there). Nothing when
   * either person blocked the other, or when the person told isn't active (safety-only and
   * deletion-only). Declined, withdrawn and expired requests are private: no notice.
   */
  async partnerRequestChanged(change: {
    readonly key: Extract<NotificationKey, 'partner.request-received' | 'partner.request-accepted'>;
    readonly requestId: string;
    readonly actorId: string;
    readonly recipientId: string;
  }): Promise<void> {
    await this.safely(change.key, async () => {
      const { key, requestId, actorId, recipientId } = change;
      if (actorId === recipientId) return;
      const [recipient, blocks] = await Promise.all([
        this.prisma.user.findUnique({ where: { id: recipientId }, select: { status: true } }),
        this.prisma.userBlock.count({
          where: {
            OR: [
              { blockerId: actorId, blockedId: recipientId },
              { blockerId: recipientId, blockedId: actorId },
            ],
          },
        }),
      ]);
      if (recipient?.status !== 'ACTIVE' || blocks > 0) return;
      const ref = { requestId, actorId };
      await this.notifications.create(recipientId, key, ref);
      await this.producer.deliver({ notificationKey: key, userId: recipientId, ref });
    });
  }

  // Sessions

  /**
   * Every change to a session comes through here (booked, accepted, moved, declined, left,
   * cancelled, no-show, by candidates or administrators): live updates, reminders, notices,
   * and a sync of the connected calendars of the people in it.
   */
  async sessionChanged(sessionId: string, change: SessionChange): Promise<void> {
    await this.safely('calendar sync', async () => {
      await this.calendars?.sessionChanged(sessionId);
    });
    await this.safely(`session ${change.key ?? 'updated'}`, async () => {
      const participants = await this.prisma.studySessionParticipant.findMany({
        where: { sessionId },
        select: { userId: true },
      });
      this.realtime.sessionUpdated(
        participants.map((p) => p.userId),
        sessionId,
      );
      if (change.reminders === 'schedule') await this.scheduleReminders(sessionId);
      if (change.reminders === 'cancel') {
        await this.producer.cancelReminders(
          sessionId,
          participants.map((p) => p.userId),
        );
      }
      if (change.cancelRemindersFor?.length) {
        await this.producer.cancelReminders(sessionId, change.cancelRemindersFor);
      }
      if (!change.key) return;
      const ref = {
        sessionId,
        ...(change.actorId ? { actorId: change.actorId } : {}),
      };
      for (const userId of new Set(change.recipients)) {
        if (userId === change.actorId) continue;
        await this.notifications.create(userId, change.key, ref);
        await this.producer.deliver({ notificationKey: change.key, userId, ref });
      }
    });
  }

  /** Someone was marked as not joining: they get the missed-session email if the rule is on. */
  async sessionMissed(sessionId: string, userId: string, actorId: string): Promise<void> {
    await this.safely('session missed', async () => {
      const rules = await this.settings.rules();
      if (!rules.session.missedSession) return;
      await this.producer.deliver({
        notificationKey: 'session.missed',
        userId,
        ref: { sessionId, actorId },
      });
    });
  }

  /** Reminders and "room is open" for everyone booked in, from the session rule. */
  async scheduleReminders(sessionId: string): Promise<void> {
    const session = await this.prisma.studySession.findUnique({
      where: { id: sessionId },
      select: {
        status: true,
        startsAt: true,
        endsAt: true,
        participants: { select: { userId: true, response: true, leftAt: true } },
      },
    });
    if (!session) return;
    await this.producer.cancelReminders(
      sessionId,
      session.participants.map((p) => p.userId),
    );
    if (session.status !== 'CONFIRMED') return;
    const rule = (await this.settings.rules()).session;
    const times = reminderTimes(session.startsAt, rule, RULES.roomOpenBeforeMs);
    const now = new Date();
    const startsAt = session.startsAt.toISOString();
    const present = session.participants.filter((p) => p.response === 'ACCEPTED' && !p.leftAt);
    for (const { userId } of present) {
      if (times.first > now) {
        await this.producer.sessionReminder(
          { sessionId, userId, which: 'first', startsAt },
          times.first,
          now,
        );
      }
      if (times.second && times.second > now) {
        await this.producer.sessionReminder(
          { sessionId, userId, which: 'second', startsAt },
          times.second,
          now,
        );
      }
      if (times.roomOpen && times.roomOpen > now) {
        await this.producer.roomOpen({ sessionId, userId, startsAt }, times.roomOpen, now);
      }
      // "Rate your session": planned whatever the rule says; the worker checks it on the day.
      const askAt = new Date(session.endsAt.getTime() + FEEDBACK_RULES.askDelayMs);
      if (askAt > now) {
        await this.producer.sessionFeedback(
          { sessionId, userId, endsAt: session.endsAt.toISOString() },
          askAt,
          now,
        );
      }
    }
  }

  // Moderation

  /** A decision about this person: the in-app notice and their Account standing page. */
  async decisionMade(userId: string, decisionId: string, kind: string): Promise<void> {
    await this.safely('moderation decision', async () => {
      if (kind !== 'dismiss') {
        await this.notifications.create(userId, 'moderation.notice', { decisionId });
      }
      this.realtime.standingUpdated(userId);
      if (kind === 'restrict') await this.everyConversationUpdated(userId);
    });
  }

  /** The case was closed: everyone who reported it hears that it was reviewed. */
  async reportsReviewed(caseId: string): Promise<void> {
    await this.safely('reports reviewed', async () => {
      const reports = await this.prisma.userReport.findMany({
        where: { caseId, reporterId: { not: null }, reporter: { status: 'ACTIVE' } },
        select: { reporterId: true },
      });
      const reporters = new Set(
        reports.map((r) => r.reporterId).filter((id): id is string => id !== null),
      );
      for (const userId of reporters) {
        await this.notifications.create(userId, 'moderation.report-reviewed', { caseId });
        this.realtime.standingUpdated(userId);
      }
    });
  }

  async appealAnswered(
    userId: string,
    appeal: { appealId: string; decisionId: string; changedRestriction: boolean },
  ): Promise<void> {
    await this.safely('appeal answered', async () => {
      await this.notifications.create(userId, 'moderation.appeal-answered', {
        appealId: appeal.appealId,
        decisionId: appeal.decisionId,
      });
      this.realtime.standingUpdated(userId);
      if (appeal.changedRestriction) await this.everyConversationUpdated(userId);
    });
  }

  /** A report was created or a case changed: the Moderation badge of every moderator. */
  async moderationChanged(): Promise<void> {
    await this.safely('moderation summary', async () => {
      const open = await this.prisma.moderationCase.count({
        where: { status: { in: [...OPEN_CASE_STATUSES] } },
      });
      this.realtime.moderationSummary(open);
    });
  }

  /** A group report was sent or resolved: the Groups badge of every admin with groups.view. */
  async groupReportsChanged(): Promise<void> {
    await this.safely('group reports summary', async () => {
      const open = await this.prisma.groupReport.count({ where: { status: 'OPEN' } });
      this.realtime.groupsSummary(open);
    });
  }

  private async everyConversationUpdated(userId: string): Promise<void> {
    const rows = await this.prisma.conversationMember.findMany({
      where: { userId },
      select: { conversationId: true },
      take: MAX_CONVERSATIONS_TOUCHED,
    });
    for (const row of rows) {
      this.realtime.conversationUpdated(userId, { conversationId: row.conversationId });
    }
  }

  // Exam requests

  /**
   * An administrator added (or matched) or declined an exam someone asked for with
   * "Request it": the in-app notice and a push, besides the email the catalogue sends.
   */
  async examRequestResolved(
    userId: string,
    requestId: string,
    outcome: 'added' | 'declined',
  ): Promise<void> {
    await this.safely('exam request resolved', async () => {
      const key = outcome === 'added' ? 'exam.request-added' : 'exam.request-declined';
      await this.notifications.create(userId, key, { requestId });
      await this.producer.deliver({
        notificationKey: key,
        userId,
        ref: { requestId },
        channels: ['push'],
      });
    });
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
