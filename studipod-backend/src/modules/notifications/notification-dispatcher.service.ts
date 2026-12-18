import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { DeliverJob } from '../../queues/jobs/notification-jobs';
import { NotificationsProducer } from '../../queues/producers/notifications.producer';
import { RealtimePublisher } from '../../websocket/realtime-publisher';
import { isInvalidAddress } from '../email/email-delivery-recorder';
import { EmailContentService } from '../email/email-content.service';
import { EmailService } from '../email/email.service';
import { eventPushTag, pushActionsFor } from '../push-notifications/push-actions';
import { PushSender, type PushPayload } from '../push-notifications/push-sender';
import { LIVE_SESSION_PUSH_FILTER } from '../push-notifications/session-push-subscriptions';
import { findEntry, hrefFor, renderCopy, type CatalogueEntry } from './notification-catalogue';
import { NotificationContentService, type Person } from './notification-content.service';
import { NotificationDeliveryLog } from './notification-delivery-log';
import { GroupDigestService } from './group-digest.service';
import { channelAllowed, quietHoursDelayMs } from './notification-preferences';
import { NotificationPreferencesService } from './notification-preferences.service';
import { NotificationSettingsStore } from './notification-settings.store';
import { scheduledRuleAllows } from './scheduled-notices.rules';
import {
  NOTIFICATION_RULES as RULES,
  type DeliveryReason,
  type NotificationChannel,
} from './notifications.constants';
import { NotificationsService } from './notifications.service';
import type { ReminderRules } from './reminder-rules';

/** One channel of one message to one person. */
export interface ChannelDelivery {
  readonly key: string;
  readonly userId: string;
  readonly ref: Readonly<Record<string, string>>;
  readonly channel: NotificationChannel;
  readonly deliveryId?: string;
}

export type DeliveryOutcome =
  | {
      readonly status: 'delivered' | 'skipped' | 'failed' | 'waiting';
      readonly deliveryId: string | null;
    }
  | { readonly status: 'ignored'; readonly deliveryId: null };

/** A send that may work if tried again (the job is retried with backoff). */
export class RetryableDeliveryError extends Error {
  constructor(
    message: string,
    readonly deliveryId: string | null,
  ) {
    super(message);
    this.name = 'RetryableDeliveryError';
  }
}

/** Default channels for a deliver job: every channel except in-app (the API writes that). */
export function deliveryChannels(job: DeliverJob): NotificationChannel[] {
  const entry = findEntry(job.notificationKey);
  if (job.channels) return [...job.channels];
  return (entry?.channels ?? []).filter((channel) => channel !== 'inApp');
}

const REMINDER_KEYS: ReadonlySet<string> = new Set([
  'session.reminder',
  'session.room-open',
  'session.partner-waiting',
]);
/** Useless later: in quiet hours they are skipped, never held back. */
const NOW_OR_NEVER_KEYS: ReadonlySet<string> = new Set(['session.partner-waiting']);

/**
 * Sends one message on one channel in the worker: checks the account, the administrator's
 * switches and rules, the person's preferences and quiet hours, then sends push (web-push)
 * or email (EmailService), writing the delivery log as it goes.
 */
@Injectable()
export class NotificationDispatcher {
  private readonly logger = new Logger(NotificationDispatcher.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly content: NotificationContentService,
    private readonly settings: NotificationSettingsStore,
    private readonly preferences: NotificationPreferencesService,
    private readonly notifications: NotificationsService,
    private readonly log: NotificationDeliveryLog,
    private readonly push: PushSender,
    private readonly emailContent: EmailContentService,
    private readonly mailer: EmailService,
    private readonly producer: NotificationsProducer,
    private readonly realtime: RealtimePublisher,
    private readonly digests: GroupDigestService,
  ) {}

  /**
   * Delivers on one channel. Throws RetryableDeliveryError when a push service or the email
   * provider failed and another attempt may work; on the last attempt the row is marked
   * failed instead and administrators are told.
   */
  async deliver(input: ChannelDelivery, isLastAttempt: boolean): Promise<DeliveryOutcome> {
    const entry = findEntry(input.key);
    if (!entry || !entry.channels.includes(input.channel)) {
      return { status: 'ignored', deliveryId: null };
    }
    if (input.channel === 'inApp') return this.inApp(entry, input);
    const deliveryId =
      input.deliveryId ??
      (await this.log.open({
        key: entry.key,
        channel: input.channel,
        userId: input.userId,
        ref: input.ref,
      }));
    const person = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        photoKey: true,
        status: true,
      },
    });
    const rules = await this.settings.rules();
    const reason = person
      ? await this.skipReason(entry, input.channel, person, rules)
      : 'deletion-only';
    if (reason) return this.finish(deliveryId, 'skipped', reason);
    // Study group emails wait for the person's daily or weekly digest when they chose one.
    if (
      input.channel === 'email' &&
      entry.group === 'groups' &&
      (await this.digests.hold(input.userId, entry.key, input.ref))
    ) {
      return this.finish(deliveryId, 'skipped', 'in-digest');
    }
    try {
      return input.channel === 'push'
        ? await this.sendPush(entry, input, person as Person, deliveryId, rules)
        : await this.sendEmail(entry, input, person as Person, deliveryId);
    } catch (error: unknown) {
      if (!(error instanceof RetryableDeliveryError)) throw error;
      if (!isLastAttempt) {
        await this.log.update(deliveryId, { status: 'sending', reason: 'provider-error' });
        throw new RetryableDeliveryError(error.message, deliveryId);
      }
      return this.finish(deliveryId, 'failed', 'provider-error');
    }
  }

  private async inApp(entry: CatalogueEntry, input: ChannelDelivery): Promise<DeliveryOutcome> {
    const person = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: { status: true },
    });
    if (!person || (person.status !== 'ACTIVE' && !entry.isAlwaysOn)) {
      return { status: 'skipped', deliveryId: null };
    }
    const created = await this.notifications.create(input.userId, entry.key, { ...input.ref });
    return { status: created ? 'delivered' : 'skipped', deliveryId: null };
  }

  private async skipReason(
    entry: CatalogueEntry,
    channel: NotificationChannel,
    person: Person,
    rules: ReminderRules,
  ): Promise<DeliveryReason | null> {
    if (person.status !== 'ACTIVE' && !entry.isAlwaysOn) {
      return person.status === 'DEACTIVATED' ? 'deletion-only' : 'safety-only';
    }
    if (!(await this.adminAllows(entry, channel, rules))) return 'turned-off-by-admin';
    const preferences = await this.preferences.forDelivery(person.id);
    if (!channelAllowed(preferences.groups, entry.group, channel)) return 'turned-off-by-person';
    if (channel === 'push' && !this.push.isAvailable()) return 'not-set-up';
    return null;
  }

  /** The administrator's switch for this channel, and the rule behind reminder messages. */
  private async adminAllows(
    entry: CatalogueEntry,
    channel: NotificationChannel,
    rules: ReminderRules,
  ): Promise<boolean> {
    if (entry.key === 'session.room-open' && !rules.session.roomOpen) return false;
    if (entry.key === 'session.missed' && !rules.session.missedSession) return false;
    if (entry.key === 'account.come-back' && !rules.inactivity.comeBack) return false;
    if (entry.key === 'account.exam-day' && !rules.inactivity.examDays) return false;
    if (!scheduledRuleAllows(entry.key, channel, rules)) return false;
    if (entry.isAlwaysOn) return true;
    if (channel === 'email') {
      return entry.emailTemplate ? this.settings.emailEnabled(entry.emailTemplate) : false;
    }
    const template = await this.settings.template(entry.key, 'push');
    return template?.isEnabled ?? false;
  }

  private async sendPush(
    entry: CatalogueEntry,
    input: ChannelDelivery,
    person: Person,
    deliveryId: string | null,
    rules: ReminderRules,
  ): Promise<DeliveryOutcome> {
    const subscriptions = await this.prisma.pushSubscription.findMany({
      // Never a browser whose sign-in has ended (logged out or signed out there).
      where: { userId: person.id, ...LIVE_SESSION_PUSH_FILTER },
      select: { id: true, endpoint: true, p256dh: true, auth: true },
    });
    if (subscriptions.length === 0) return this.finish(deliveryId, 'skipped', 'no-device');

    const ignoresQuiet = REMINDER_KEYS.has(entry.key) && rules.session.ignoreQuietHours;
    if (!ignoresQuiet) {
      const waiting = await this.waitForQuietHours(entry, input, person, deliveryId);
      if (waiting) return waiting;
    }

    const template = await this.settings.template(entry.key, 'push');
    const item = { key: entry.key, userId: person.id, data: input.ref };
    const { data } = this.content.fields(item, await this.content.load([item]));
    const copy = renderCopy(entry, template ?? { title: entry.name, body: '' }, data);
    await this.log.update(deliveryId, { status: 'sending', tried: input.deliveryId !== undefined });

    const href = hrefFor(entry.key, input.ref);
    const actions = pushActionsFor(entry.key, input.ref, href);
    const payload: PushPayload = {
      title: copy.title,
      body: copy.body,
      href,
      tag:
        eventPushTag(entry.key, input.ref) ??
        input.ref.conversationId ??
        input.ref.sessionId ??
        input.ref.requestId ??
        input.ref.announcementId ??
        entry.key,
      // The number on the installed app's icon.
      badgeCount: await this.notifications.unreadCount(person.id),
      ...(actions.length > 0 ? { actions } : {}),
    };

    let sent = 0;
    let gone = 0;
    let failed = 0;
    for (const subscription of subscriptions) {
      try {
        const result = await this.push.send(subscription, payload);
        if (result === 'gone') {
          gone += 1;
          await this.prisma.pushSubscription.deleteMany({ where: { id: subscription.id } });
        } else {
          sent += 1;
          await this.prisma.pushSubscription.update({
            where: { id: subscription.id },
            data: { lastUsedAt: new Date() },
          });
        }
      } catch (error: unknown) {
        failed += 1;
        this.logger.warn(`A push could not be sent: ${String(error)}`);
      }
    }
    if (sent > 0) return this.finish(deliveryId, 'delivered', null);
    if (failed === 0 && gone > 0) return this.finish(deliveryId, 'failed', 'expired-subscription');
    throw new RetryableDeliveryError('Every push service failed', deliveryId);
  }

  /** In quiet hours a push waits for them to end, unless it would arrive too late. */
  private async waitForQuietHours(
    entry: CatalogueEntry,
    input: ChannelDelivery,
    person: Person,
    deliveryId: string | null,
  ): Promise<DeliveryOutcome | null> {
    const preferences = await this.preferences.forDelivery(person.id);
    const now = new Date();
    const delay = quietHoursDelayMs(
      now,
      preferences.quietHours,
      await this.content.timeZone(person.id),
    );
    if (delay <= 0) return null;
    if (NOW_OR_NEVER_KEYS.has(entry.key)) return this.finish(deliveryId, 'skipped', 'quiet-hours');
    const created = deliveryId
      ? await this.prisma.notificationDelivery.findUnique({
          where: { id: deliveryId },
          select: { createdAt: true },
        })
      : null;
    const since = created?.createdAt.getTime() ?? now.getTime();
    if (now.getTime() + delay - since > RULES.quietHoursExpiryMs) {
      return this.finish(deliveryId, 'skipped', 'quiet-hours');
    }
    await this.log.update(deliveryId, { status: 'sending', reason: 'quiet-hours' });
    await this.producer.deliver(
      {
        notificationKey: entry.key,
        userId: person.id,
        ref: input.ref,
        channels: ['push'],
        ...(deliveryId ? { deliveryId } : {}),
      },
      { delay },
    );
    return { status: 'waiting', deliveryId };
  }

  private async sendEmail(
    entry: CatalogueEntry,
    input: ChannelDelivery,
    person: Person,
    deliveryId: string | null,
  ): Promise<DeliveryOutcome> {
    if (!entry.emailTemplate) return this.finish(deliveryId, 'skipped', 'turned-off-by-admin');
    const item = { key: entry.key, userId: person.id, data: input.ref };
    const { data } = this.content.fields(item, await this.content.load([item]));
    const rendered = await this.emailContent.compose(
      entry.emailTemplate,
      person.email,
      Object.fromEntries(Object.entries(data).filter((pair) => pair[1] !== undefined)),
    );
    await this.log.update(deliveryId, { status: 'sending', tried: input.deliveryId !== undefined });
    try {
      await this.mailer.send({
        ...rendered,
        tracking: {
          templateKey: entry.emailTemplate,
          userId: person.id,
          ref: input.ref,
          ...(deliveryId ? { deliveryId } : {}),
        },
      });
    } catch (error: unknown) {
      if (isInvalidAddress(error)) return this.finish(deliveryId, 'failed', 'invalid-address');
      throw new RetryableDeliveryError(
        error instanceof Error ? error.message : String(error),
        deliveryId,
      );
    }
    return this.finish(deliveryId, 'delivered', null);
  }

  private async finish(
    deliveryId: string | null,
    status: 'delivered' | 'skipped' | 'failed',
    reason: DeliveryReason | null,
  ): Promise<DeliveryOutcome> {
    await this.log.update(deliveryId, { status, reason });
    if (status === 'failed' && deliveryId) this.realtime.notificationFailed(deliveryId);
    return { status, deliveryId };
  }
}
