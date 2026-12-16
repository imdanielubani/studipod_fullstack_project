import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsProducer } from '../../queues/producers/notifications.producer';
import { AuditLogService, AuditOutcome } from '../admin/audit-logs/audit-log.service';
import { audienceJson, audienceWhere, normaliseAudience } from './announcement-audience';
import { ANNOUNCEMENT_LOCK, nextFreeTime, takenTimes } from './announcement-schedule';
import type { NotificationKey } from './notification-catalogue';
import {
  NOTIFICATIONS_AUDIT as AUDIT,
  NOTIFICATION_RULES as RULES,
  type NotificationChannel,
} from './notifications.constants';
import { NotificationsService } from './notifications.service';

export const ANNOUNCEMENT_KEY: NotificationKey = 'account.announcement';

/** What one batch did. */
export type AnnouncementBatchResult =
  | { readonly status: 'skipped' }
  | { readonly status: 'sending' | 'sent'; readonly reached: number; readonly created: number };

/** What starting a scheduled announcement did. */
export type AnnouncementStartResult =
  | { readonly status: 'skipped' | 'started' }
  | { readonly status: 'waiting' | 'postponed'; readonly until: string };

type StartClaim =
  | { readonly kind: 'postpone'; readonly free: Date }
  | { readonly kind: 'claimed'; readonly started: boolean };

/** The channels the worker queues for each person, besides the in-app notice. */
export function announcementChannels(row: {
  readonly push: boolean;
  readonly email: boolean;
}): NotificationChannel[] {
  return [...(row.push ? (['push'] as const) : []), ...(row.email ? (['email'] as const) : [])];
}

/**
 * Sends an administrator's announcement in the worker, one batch of people per job: active
 * candidates in its audience (home country, exam, verified email) who had an account when
 * sending started, in id order. Each gets the in-app
 * notice (once, even when a batch is tried again) and, when the administrator chose them,
 * push and email through the usual deliveries (preferences, quiet hours and the
 * safety-only and deletion-only rules apply there).
 */
@Injectable()
export class AnnouncementSender {
  private readonly logger = new Logger(AnnouncementSender.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly producer: NotificationsProducer,
    private readonly audit: AuditLogService,
  ) {}

  async sendBatch(announcementId: string, now = new Date()): Promise<AnnouncementBatchResult> {
    const row = await this.prisma.announcement.findUnique({
      where: { id: announcementId },
      select: {
        id: true,
        status: true,
        push: true,
        email: true,
        confirmedAt: true,
        startedAt: true,
        audience: true,
        cursor: true,
      },
    });
    // Rows from before scheduling existed have no startedAt: they started when confirmed.
    const startedAt = row?.startedAt ?? row?.confirmedAt;
    if (!row || !startedAt || (row.status !== 'queued' && row.status !== 'sending')) {
      return { status: 'skipped' };
    }
    const people = await this.prisma.user.findMany({
      where: {
        ...audienceWhere(normaliseAudience(row.audience), startedAt),
        ...(row.cursor ? { id: { gt: row.cursor } } : {}),
      },
      orderBy: { id: 'asc' },
      take: RULES.announcementBatchSize,
      select: { id: true },
    });
    const ids = people.map((person) => person.id);
    const already = new Set(
      ids.length === 0
        ? []
        : (
            await this.prisma.notification.findMany({
              where: {
                type: ANNOUNCEMENT_KEY,
                userId: { in: ids },
                data: { path: ['announcementId'], equals: row.id },
              },
              select: { userId: true },
            })
          ).map((notice) => notice.userId),
    );
    const channels = announcementChannels(row);
    const ref = { announcementId: row.id };
    let created = 0;
    for (const userId of ids) {
      if (already.has(userId)) continue;
      if (await this.notifications.create(userId, ANNOUNCEMENT_KEY, ref)) created += 1;
      if (channels.length > 0) {
        await this.producer.deliver({ notificationKey: ANNOUNCEMENT_KEY, userId, ref, channels });
      }
    }
    const last = ids.at(-1);
    const done = ids.length < RULES.announcementBatchSize;
    await this.prisma.announcement.update({
      where: { id: row.id },
      data: {
        status: done ? 'sent' : 'sending',
        inAppCount: { increment: created },
        ...(last ? { cursor: last } : {}),
        ...(done ? { sentAt: now } : {}),
      },
    });
    if (!done && last) {
      const queued = await this.producer.announcement({ announcementId: row.id, after: last });
      if (!queued) throw new Error('Could not queue the next announcement batch');
    }
    if (done) this.logger.log(`Announcement ${row.id} sent`);
    return { status: done ? 'sent' : 'sending', reached: ids.length, created };
  }

  /**
   * Starts a scheduled announcement when its time comes: still scheduled (not cancelled),
   * due, and no other announcement started in the last 10 minutes (otherwise it waits until
   * it may go). The audience is fixed now: candidates who join later don't get it.
   */
  async start(announcementId: string, now = new Date()): Promise<AnnouncementStartResult> {
    const row = await this.prisma.announcement.findUnique({
      where: { id: announcementId },
      select: { id: true, status: true, scheduledAt: true },
    });
    if (row?.status !== 'scheduled' || !row.scheduledAt) return { status: 'skipped' };
    if (row.scheduledAt > now) {
      await this.later(row.id, row.scheduledAt, now);
      return { status: 'waiting', until: row.scheduledAt.toISOString() };
    }
    const outcome = await this.prisma.$transaction(async (tx): Promise<StartClaim> => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${ANNOUNCEMENT_LOCK}))`;
      const taken = await takenTimes(tx, now, { exceptId: row.id, startedOnly: true });
      const free = nextFreeTime(taken, now);
      if (free) return { kind: 'postpone', free };
      const { count } = await tx.announcement.updateMany({
        where: { id: row.id, status: 'scheduled' },
        data: { status: 'queued', startedAt: now },
      });
      return { kind: 'claimed', started: count > 0 };
    });
    if (outcome.kind === 'postpone') {
      await this.later(row.id, outcome.free, now);
      return { status: 'postponed', until: outcome.free.toISOString() };
    }
    if (!outcome.started) return { status: 'skipped' };
    if (!(await this.producer.announcement({ announcementId: row.id }))) {
      // Back to scheduled, so a retry (or the sweep) starts it again.
      await this.prisma.announcement.updateMany({
        where: { id: row.id, status: 'queued', cursor: null },
        data: { status: 'scheduled', startedAt: null },
      });
      throw new Error('Could not queue the first announcement batch');
    }
    await this.recordStart(row.id, row.scheduledAt);
    this.logger.log(`Scheduled announcement ${row.id} started`);
    return { status: 'started' };
  }

  /** Scheduled announcements whose time has passed but haven't started (lost jobs, restarts). */
  async sweep(now = new Date()): Promise<{ readonly started: number }> {
    const due = await this.prisma.announcement.findMany({
      where: { status: 'scheduled', scheduledAt: { lte: now } },
      orderBy: { scheduledAt: 'asc' },
      select: { id: true },
      take: RULES.announcementBatchSize,
    });
    let started = 0;
    for (const { id } of due) {
      if ((await this.start(id, now)).status === 'started') started += 1;
    }
    return { started };
  }

  private async later(id: string, at: Date, now: Date): Promise<void> {
    const queued = await this.producer.announcementStart({ announcementId: id }, at, now);
    if (!queued) this.logger.warn(`Announcement ${id}: start not queued; the sweep will start it`);
  }

  private async recordStart(id: string, scheduledAt: Date): Promise<void> {
    const saved = await this.prisma.announcement.findUnique({
      where: { id },
      select: { createdById: true, audience: true },
    });
    await this.audit.recordSafely({
      action: AUDIT.announcementStarted,
      outcome: AuditOutcome.SUCCESS,
      metadata: {
        announcementId: id,
        scheduledAt: scheduledAt.toISOString(),
        scheduledBy: saved?.createdById ?? null,
        audience: audienceJson(normaliseAudience(saved?.audience)),
      },
    });
  }
}
