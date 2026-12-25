import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { VerificationRemindersService } from '../../gateway/candidate-auth/verification-reminders.service';
import { DataExportBuilder } from '../../modules/data-export/data-export-builder.service';
import { FeedStorySweeper } from '../../modules/feed/feed-story-sweeper.service';
import { AnnouncementSender } from '../../modules/notifications/announcement-sender.service';
import {
  NotificationDispatcher,
  RetryableDeliveryError,
  deliveryChannels,
} from '../../modules/notifications/notification-dispatcher.service';
import { findEntry } from '../../modules/notifications/notification-catalogue';
import { reminderKept, type ReminderSlot } from '../../modules/notifications/notification-choices';
import { NotificationPreferencesService } from '../../modules/notifications/notification-preferences.service';
import { GroupDigestService } from '../../modules/notifications/group-digest.service';
import { NotificationSettingsStore } from '../../modules/notifications/notification-settings.store';
import { NOTIFICATION_RULES as RULES } from '../../modules/notifications/notifications.constants';
import { NotificationsService } from '../../modules/notifications/notifications.service';
import { EventNotifications } from '../../modules/notifications/event-notifications.service';
import { ScheduledNoticesService } from '../../modules/notifications/scheduled-notices.service';
import { ResourceFanout } from '../../modules/notifications/resource-fanout.service';
import { feedbackStatus, othersWhoTookPart } from '../../modules/feedback/feedback-rules';
import {
  EVENT_NOTICE_JOBS,
  NOTIFICATION_JOBS,
  type AnnouncementJob,
  type AnnouncementStartJob,
  type DataExportJob,
  type DeliverJob,
  type GroupDigestJob,
  type JobRef,
  type MessageEmailJob,
  type PartnerWaitingJob,
  type ResourceFanoutJob,
  type RoomOpenJob,
  type SessionFeedbackJob,
  type SessionReminderJob,
} from '../jobs/notification-jobs';
import { NotificationsProducer } from '../producers/notifications.producer';

/** What a processor needs from a BullMQ job (a plain object in unit tests). */
export interface ProcessedJob<T = unknown> {
  readonly name: string;
  readonly data: T;
  readonly attemptsMade: number;
  readonly opts: { readonly attempts?: number };
  updateData(data: T): Promise<void>;
}

const DAY_MS = 86_400_000;
/** Group notices for people who aren't (or are no longer) members. */
const NOT_MEMBER_GROUP_KEYS: ReadonlySet<string> = new Set([
  'group.invited',
  'group.removed',
  'group.deleted',
]);
/** Notices naming someone: nothing once either person blocked the other after queueing. */
const BLOCK_CHECKED_KEYS: ReadonlySet<string> = new Set([
  'group.member-joined',
  'group.mention',
  'message.reaction',
  'session.partner-waiting',
  'feed.like',
  'feed.comment',
  'feed.reply',
  'feed.comment-like',
]);
const BATCH_SIZE = 500;

/**
 * Runs the jobs of the "notifications" queue in the worker: deliveries (push and email),
 * the unread-message email, session reminders, "room is open", the daily come-back and
 * exam-day messages, the daily purge, and the hourly reminders to verify an email.
 */
@Injectable()
export class NotificationsProcessor {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly dispatcher: NotificationDispatcher,
    private readonly notifications: NotificationsService,
    private readonly settings: NotificationSettingsStore,
    private readonly producer: NotificationsProducer,
    private readonly verifyReminders: VerificationRemindersService,
    private readonly dataExports: DataExportBuilder,
    private readonly announcements: AnnouncementSender,
    private readonly eventNotices: EventNotifications,
    private readonly scheduledNotices: ScheduledNoticesService,
    private readonly preferences: NotificationPreferencesService,
    private readonly groupDigests: GroupDigestService,
    @Optional() private readonly storySweeper?: FeedStorySweeper,
    @Optional() private readonly resourceFanout?: ResourceFanout,
  ) {}

  async process(job: ProcessedJob, now = new Date()): Promise<unknown> {
    switch (job.name) {
      case NOTIFICATION_JOBS.deliver:
        return this.deliver(job as ProcessedJob<DeliverJob>);
      case NOTIFICATION_JOBS.messageEmail:
        return this.messageEmail(job as ProcessedJob<MessageEmailJob>);
      case NOTIFICATION_JOBS.sessionReminder:
        return this.sessionReminder(job.data as SessionReminderJob);
      case NOTIFICATION_JOBS.roomOpen:
        return this.roomOpen(job.data as RoomOpenJob);
      case NOTIFICATION_JOBS.sessionFeedback:
        return this.sessionFeedback(job.data as SessionFeedbackJob, now);
      case EVENT_NOTICE_JOBS.partnerWaiting:
        return this.partnerWaiting(job.data as PartnerWaitingJob, now);
      case EVENT_NOTICE_JOBS.requestExpirySweep:
        return this.eventNotices.requestsExpiring(now);
      case NOTIFICATION_JOBS.purge:
        return this.purge(now);
      case NOTIFICATION_JOBS.comeBack:
        return this.comeBack(now);
      case NOTIFICATION_JOBS.examDay:
        return this.examDay(now);
      case NOTIFICATION_JOBS.verifyReminders:
        return this.verifyReminders.run(now);
      case NOTIFICATION_JOBS.dataExport:
        return this.dataExports.build(
          (job.data as DataExportJob).exportId,
          job.attemptsMade + 1 >= (job.opts.attempts ?? 1),
        );
      case NOTIFICATION_JOBS.dataExportSweep:
        return this.dataExports.sweep(now);
      case NOTIFICATION_JOBS.storySweep:
        return this.storySweeper?.sweep(now) ?? null;
      case NOTIFICATION_JOBS.announcement:
        return this.announcements.sendBatch((job.data as AnnouncementJob).announcementId, now);
      case NOTIFICATION_JOBS.announcementStart:
        return this.announcements.start((job.data as AnnouncementStartJob).announcementId, now);
      case NOTIFICATION_JOBS.announcementSweep:
        return this.announcements.sweep(now);
      case NOTIFICATION_JOBS.scheduledNotices:
        return this.scheduledNotices.runHourly(now);
      case NOTIFICATION_JOBS.examDirectory:
        return this.scheduledNotices.runDaily(now);
      case NOTIFICATION_JOBS.resourceFanout: {
        const fanout = job.data as ResourceFanoutJob;
        if (!this.resourceFanout) return { status: 'skipped' };
        return this.resourceFanout.sendBatch(fanout.resourceId, fanout.after);
      }
      case NOTIFICATION_JOBS.groupDigest: {
        const digest = job.data as GroupDigestJob;
        return this.groupDigests.send(digest.userId, new Date(digest.until), digest.period);
      }
      default:
        this.logger.warn(`Unknown job "${job.name}" ignored`);
        return null;
    }
  }

  /** One channel per job, so a retry never sends a channel twice. */
  async deliver(job: ProcessedJob<DeliverJob>): Promise<unknown> {
    const channels = deliveryChannels(job.data);
    if (channels.length === 0) return { status: 'ignored' };
    if (channels.length > 1) {
      for (const channel of channels) {
        const queued = await this.producer.deliver({ ...job.data, channels: [channel] });
        if (!queued) throw new Error(`Could not queue the ${channel} delivery`);
      }
      return { fannedOut: channels };
    }
    if (await this.leftTheGroup(job.data)) return { status: 'skipped' };
    if (await this.blockedSince(job.data)) return { status: 'skipped' };
    const [channel] = channels as [(typeof channels)[number]];
    const isLastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    try {
      return await this.dispatcher.deliver(
        {
          key: job.data.notificationKey,
          userId: job.data.userId,
          ref: job.data.ref,
          channel,
          ...(job.data.deliveryId ? { deliveryId: job.data.deliveryId } : {}),
        },
        isLastAttempt,
      );
    } catch (error: unknown) {
      // Keep the delivery row, so the retry updates it instead of writing another.
      if (error instanceof RetryableDeliveryError && error.deliveryId && !job.data.deliveryId) {
        await job.updateData({ ...job.data, deliveryId: error.deliveryId });
      }
      throw error;
    }
  }

  /**
   * Group notices (other than invitations) are only for current members: someone removed or
   * gone since the job was queued, or a deleted group, gets nothing.
   */
  private async leftTheGroup(job: DeliverJob): Promise<boolean> {
    const { notificationKey: key, userId, ref } = job;
    if (!key.startsWith('group.') || NOT_MEMBER_GROUP_KEYS.has(key)) return false;
    if (key === 'group.message') {
      if (!ref.conversationId) return true;
      const member = await this.prisma.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId: ref.conversationId, userId } },
        select: { userId: true },
      });
      return member === null;
    }
    if (!ref.groupId) return true;
    const member = await this.prisma.groupMember.findFirst({
      where: { groupId: ref.groupId, userId, group: { status: { not: 'DELETED' } } },
      select: { userId: true },
    });
    return member === null;
  }

  /** Partner notices: nothing once either person blocked the other after it was queued. */
  private async blockedSince(job: DeliverJob): Promise<boolean> {
    const { notificationKey: key, userId, ref } = job;
    const checked = key.startsWith('partner.') || BLOCK_CHECKED_KEYS.has(key);
    if (!checked || !ref.actorId) return false;
    const blocks = await this.prisma.userBlock.count({
      where: {
        OR: [
          { blockerId: userId, blockedId: ref.actorId },
          { blockerId: ref.actorId, blockedId: userId },
        ],
      },
    });
    return blocks > 0;
  }

  /** A message request this person deleted, or a conversation with someone blocked either way. */
  private async isUnwanted(userId: string, conversationId: string): Promise<boolean> {
    const row = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: {
        userAId: true,
        userBId: true,
        requesterId: true,
        declinedAt: true,
        acceptedAt: true,
      },
    });
    // Study group chats have no unread-message email.
    if (!row || row.userAId === null || row.userBId === null) return true;
    const declined =
      row.requesterId !== null &&
      row.requesterId !== userId &&
      row.declinedAt !== null &&
      row.acceptedAt === null;
    if (declined) return true;
    const otherId = row.userAId === userId ? row.userBId : row.userAId;
    const blocks = await this.prisma.userBlock.count({
      where: {
        OR: [
          { blockerId: userId, blockedId: otherId },
          { blockerId: otherId, blockedId: userId },
        ],
      },
    });
    return blocks > 0;
  }

  /** 15 minutes after a message: an email only when it is still unread. */
  async messageEmail(job: ProcessedJob<MessageEmailJob>): Promise<unknown> {
    const { userId, conversationId } = job.data;
    const member = await this.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      select: { lastReadAt: true, mutedAt: true },
    });
    if (!member || member.mutedAt) return { status: 'skipped' };
    if (await this.isUnwanted(userId, conversationId)) return { status: 'skipped' };
    const unread = await this.prisma.message.findMany({
      where: {
        conversationId,
        senderId: { not: userId },
        removedAt: null,
        deletedAt: null,
        hides: { none: { userId } },
        ...(member.lastReadAt ? { createdAt: { gt: member.lastReadAt } } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, senderId: true },
      take: 100,
    });
    const latest = unread[0];
    if (!latest) return { status: 'read' };
    const ref: JobRef = {
      conversationId,
      messageId: latest.id,
      actorId: latest.senderId,
      count: String(unread.length),
    };
    const queued = await this.producer.deliver({
      notificationKey: 'message.received',
      userId,
      ref,
      channels: ['email'],
    });
    if (!queued) throw new Error('Could not queue the message email');
    return { status: 'queued' };
  }

  async sessionReminder(job: SessionReminderJob): Promise<unknown> {
    const rule = (await this.settings.rules()).session;
    if (job.which === 'second' && !rule.secondBefore) return { status: 'skipped' };
    if (!(await this.wantsReminder(job.userId, job.which))) return { status: 'turned-off' };
    if (!(await this.stillBooked(job.sessionId, job.userId, job.startsAt))) {
      return { status: 'skipped' };
    }
    await this.notify(job.userId, 'session.reminder', { sessionId: job.sessionId });
    return { status: 'queued' };
  }

  async roomOpen(job: RoomOpenJob): Promise<unknown> {
    const rule = (await this.settings.rules()).session;
    if (!rule.roomOpen) return { status: 'skipped' };
    if (!(await this.wantsReminder(job.userId, 'roomOpen'))) return { status: 'turned-off' };
    if (!(await this.stillBooked(job.sessionId, job.userId, job.startsAt))) {
      return { status: 'skipped' };
    }
    await this.notify(job.userId, 'session.room-open', { sessionId: job.sessionId });
    return { status: 'queued' };
  }

  /**
   * 15 minutes after the end: "Rate your session" to someone who took part, once, unless the
   * rule is off, the session moved, the 7 days passed or they already gave feedback. Named
   * after the first other person who took part (the organiser first) and isn't blocked
   * either way.
   */
  async sessionFeedback(job: SessionFeedbackJob, now: Date): Promise<unknown> {
    const rule = (await this.settings.rules()).session;
    if (!rule.rateSession) return { status: 'skipped' };
    const { sessionId, userId } = job;
    const session = await this.prisma.studySession.findUnique({
      where: { id: sessionId },
      select: {
        status: true,
        endsAt: true,
        participants: {
          select: {
            userId: true,
            response: true,
            leftAt: true,
            noShowAt: true,
            noShowReversedAt: true,
          },
          orderBy: [{ role: 'asc' }, { userId: 'asc' }],
        },
      },
    });
    if (!session || session.endsAt.toISOString() !== job.endsAt) return { status: 'skipped' };
    if (feedbackStatus(session, userId, null, now) !== 'open') return { status: 'skipped' };
    const [given, asked] = await Promise.all([
      this.prisma.sessionFeedback.count({ where: { sessionId, userId } }),
      this.prisma.notification.count({
        where: {
          userId,
          type: 'session.feedback',
          data: { path: ['sessionId'], equals: sessionId },
        },
      }),
    ]);
    if (given > 0 || asked > 0) return { status: 'skipped' };
    const others = othersWhoTookPart(session, userId).map((seat) => seat.userId);
    const blocks = await this.prisma.userBlock.findMany({
      where: {
        OR: [
          { blockerId: userId, blockedId: { in: others } },
          { blockedId: userId, blockerId: { in: others } },
        ],
      },
      select: { blockerId: true, blockedId: true },
    });
    const blocked = new Set(blocks.flatMap((block) => [block.blockerId, block.blockedId]));
    // Nobody to name who isn't blocked either way: no nudge (Sessions still offers "Rate").
    const actorId = others.find((id) => !blocked.has(id));
    if (!actorId) return { status: 'skipped' };
    await this.notify(userId, 'session.feedback', { sessionId, actorId });
    return { status: 'queued' };
  }

  /** "Your partner is waiting in the room" to those booked in who haven't joined yet. */
  async partnerWaiting(job: PartnerWaitingJob, now: Date): Promise<{ told: number }> {
    return { told: await this.eventNotices.partnerWaiting(job.sessionId, job.userId, now) };
  }

  /** Deliveries older than 30 days and notifications older than 90 days. */
  async purge(now: Date): Promise<{ deliveries: number; notifications: number }> {
    const [deliveries, notifications] = await Promise.all([
      this.prisma.notificationDelivery.deleteMany({
        where: {
          createdAt: { lt: new Date(now.getTime() - RULES.deliveryRetentionDays * DAY_MS) },
        },
      }),
      this.prisma.notification.deleteMany({
        where: {
          createdAt: { lt: new Date(now.getTime() - RULES.notificationRetentionDays * DAY_MS) },
        },
      }),
    ]);
    return { deliveries: deliveries.count, notifications: notifications.count };
  }

  /** People who stopped using StudiPod exactly N days ago get one come-back email. */
  async comeBack(now: Date): Promise<{ sent: number }> {
    const rule = (await this.settings.rules()).inactivity;
    if (!rule.comeBack) return { sent: 0 };
    const until = new Date(now.getTime() - rule.comeBackAfterDays * DAY_MS);
    const from = new Date(until.getTime() - DAY_MS);
    let sent = 0;
    let cursor: string | undefined;
    for (;;) {
      const people = await this.prisma.user.findMany({
        where: { status: 'ACTIVE', lastActiveAt: { gte: from, lt: until } },
        orderBy: { id: 'asc' },
        take: BATCH_SIZE,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: { id: true },
      });
      for (const person of people) {
        await this.notify(person.id, 'account.come-back', {});
        sent += 1;
      }
      if (people.length < BATCH_SIZE) return { sent };
      cursor = people.at(-1)?.id;
    }
  }

  /** On a day someone sits their exam (from onboarding), a good-luck message. */
  async examDay(now: Date): Promise<{ sent: number }> {
    const rule = (await this.settings.rules()).inactivity;
    if (!rule.examDays) return { sent: 0 };
    const today = now.toISOString().slice(0, 10);
    const rows = await this.prisma.$queryRaw<{ user_id: string }[]>`
      SELECT o.user_id FROM candidate_onboarding o
      JOIN users u ON u.id = o.user_id
      WHERE u.status = 'ACTIVE'
        AND o.answers -> 'exam-days' -> 'days' @> ${JSON.stringify([{ date: today }])}::jsonb`;
    for (const row of rows) await this.notify(row.user_id, 'account.exam-day', {});
    return { sent: rows.length };
  }

  /** The in-app notice (when the message has one) and every other channel through deliver. */
  private async notify(userId: string, key: string, ref: JobRef): Promise<void> {
    const entry = findEntry(key);
    if (!entry) return;
    if (entry.channels.includes('inApp')) {
      await this.notifications.create(userId, entry.key, { ...ref });
    }
    if (entry.channels.some((channel) => channel !== 'inApp')) {
      await this.producer.deliver({ notificationKey: entry.key, userId, ref });
    }
  }

  /**
   * Settings › Notifications › Remind me: this person kept this reminder. Checked when it is
   * due, so a change applies to sessions already booked, and each person of a session
   * gets only the reminders they kept.
   */
  private async wantsReminder(userId: string, slot: ReminderSlot): Promise<boolean> {
    const { remindersOff } = await this.preferences.forDelivery(userId);
    return reminderKept(remindersOff, slot);
  }

  /** The session still starts when planned and this person is still in it. */
  private async stillBooked(sessionId: string, userId: string, startsAt: string): Promise<boolean> {
    const session = await this.prisma.studySession.findUnique({
      where: { id: sessionId },
      select: {
        status: true,
        startsAt: true,
        participants: { where: { userId }, select: { response: true, leftAt: true } },
      },
    });
    const seat = session?.participants[0];
    return (
      session?.status === 'CONFIRMED' &&
      session.startsAt.toISOString() === startsAt &&
      seat?.response === 'ACCEPTED' &&
      !seat.leftAt
    );
  }
}
