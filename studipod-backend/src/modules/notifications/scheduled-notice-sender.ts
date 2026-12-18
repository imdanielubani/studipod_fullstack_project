import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsProducer } from '../../queues/producers/notifications.producer';
import { getEntry, type NotificationKey } from './notification-catalogue';
import type { NotificationChannel } from './notifications.constants';
import { NotificationsService } from './notifications.service';
import type { ReminderRules } from './reminder-rules';
import { scheduledRuleAllows } from './scheduled-notices.rules';

export interface ScheduledSend {
  readonly userId: string;
  readonly key: NotificationKey;
  /** Which time this is for; with the key, sent at most once per person. */
  readonly occasion: string;
  /** Ids and numbers the words need (never message content). */
  readonly ref: Readonly<Record<string, string>>;
  /** Channels to leave out for this person (for example email to an unverified address). */
  readonly without?: readonly NotificationChannel[];
  /**
   * The time of the run, kept as when it was sent, for notices that wait a while after the
   * last one ("New people on your exam", weekly). Left out: the time it is written.
   */
  readonly at?: Date;
}

/**
 * Sends one scheduled reminder or digest exactly once: inserts its `scheduled_notices` row
 * first (the claim; a row that already exists means another run sent it), then writes the
 * in-app notice and queues push and email. The person's settings, quiet hours and account
 * status are checked again by the worker for each channel. At most once: a send that fails
 * after the claim is not tried again.
 */
@Injectable()
export class ScheduledNoticeSender {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly producer: NotificationsProducer,
  ) {}

  /** True when this run won the notice (no row existed). */
  async claim(userId: string, key: string, occasion: string, at?: Date): Promise<boolean> {
    const { count } = await this.prisma.scheduledNotice.createMany({
      data: [{ userId, key, occasion, ...(at ? { createdAt: at } : {}) }],
      skipDuplicates: true,
    });
    return count === 1;
  }

  /** The channels the administrator's rules leave on for this notice. */
  channels(key: NotificationKey, rules: ReminderRules): NotificationChannel[] {
    return getEntry(key).channels.filter((channel) => scheduledRuleAllows(key, channel, rules));
  }

  /** Claims and sends; false when it was already sent or every channel is off. */
  async send(notice: ScheduledSend, rules: ReminderRules): Promise<boolean> {
    const channels = this.channels(notice.key, rules).filter(
      (channel) => !(notice.without ?? []).includes(channel),
    );
    if (channels.length === 0) return false;
    if (!(await this.claim(notice.userId, notice.key, notice.occasion, notice.at))) return false;
    if (channels.includes('inApp')) {
      await this.notifications.create(notice.userId, notice.key, { ...notice.ref });
    }
    const others = channels.filter((channel) => channel !== 'inApp');
    if (others.length > 0) {
      await this.producer.deliver({
        notificationKey: notice.key,
        userId: notice.userId,
        ref: notice.ref,
        channels: others,
      });
    }
    return true;
  }
}
