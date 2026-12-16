import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsProducer } from '../../queues/producers/notifications.producer';
import type { NotificationKey } from './notification-catalogue';
import { NOTIFICATION_RULES as RULES, type NotificationChannel } from './notifications.constants';
import { NotificationsService } from './notifications.service';

export const ANNOUNCEMENT_KEY: NotificationKey = 'account.announcement';

/** What one batch did. */
export type AnnouncementBatchResult =
  | { readonly status: 'skipped' }
  | { readonly status: 'sending' | 'sent'; readonly reached: number; readonly created: number };

/** The channels the worker queues for each person, besides the in-app notice. */
export function announcementChannels(row: {
  readonly push: boolean;
  readonly email: boolean;
}): NotificationChannel[] {
  return [...(row.push ? (['push'] as const) : []), ...(row.email ? (['email'] as const) : [])];
}

/**
 * Sends an administrator's announcement in the worker, one batch of people per job: active
 * candidates who had an account when it was confirmed, in id order. Each gets the in-app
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
        cursor: true,
      },
    });
    if (!row?.confirmedAt || (row.status !== 'queued' && row.status !== 'sending')) {
      return { status: 'skipped' };
    }
    const people = await this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        createdAt: { lte: row.confirmedAt },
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
}
