import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { NOTIFICATION_RULES as RULES } from '../notifications/notifications.constants';
import { pushUnavailable } from '../notifications/notifications.errors';
import { pushNoDevice, pushTestFailed } from './push-notifications.errors';
import { PushSender, type PushPayload } from './push-sender';
import { LIVE_SESSION_PUSH_FILTER } from './session-push-subscriptions';

export interface PushSubscriptionInput {
  readonly endpoint: string;
  readonly keys: { readonly p256dh: string; readonly auth: string };
}

/** The words of "Send a test notification" (Settings › Notifications). */
export const TEST_PUSH: PushPayload = {
  title: 'StudiPod test notification',
  body: 'Notifications are working on this device.',
  href: '/settings/notifications',
  tag: 'studipod-test',
};

/**
 * Browser push subscriptions: one row per browser (endpoint), owned by the signed-in person
 * and linked to the sign-in (session) it was saved with, so ending that session stops push.
 */
@Injectable()
export class PushSubscriptionsService {
  private readonly logger = new Logger(PushSubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: PushSender,
  ) {}

  /**
   * Saves (or takes over) this browser's subscription for this sign-in. The webapp sends it
   * again on every start, which also links subscriptions saved before sessions were kept.
   * 409 when push isn't set up.
   */
  async subscribe(
    userId: string,
    input: PushSubscriptionInput,
    userAgent: string | null,
    sessionId: string | null = null,
  ): Promise<{ id: string }> {
    if (!this.sender.isAvailable()) throw pushUnavailable();
    const now = new Date();
    const row = await this.prisma.pushSubscription.upsert({
      where: { endpoint: input.endpoint },
      create: {
        userId,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        userAgent,
        sessionId,
        lastUsedAt: now,
      },
      update: {
        userId,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        userAgent,
        sessionId,
        lastUsedAt: now,
      },
      select: { id: true },
    });
    await this.trim(userId);
    return { id: row.id };
  }

  async unsubscribe(userId: string, endpoint: string): Promise<void> {
    await this.prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
  }

  /**
   * Sends the test notification to this browser (`endpoint`) or, without one, to every browser
   * of this person that is still signed in. Answers how many got it. 409 when push isn't set
   * up, 404 when there is no browser to send to, 502 when every push service failed.
   * Browsers the push service reports gone are forgotten.
   */
  async sendTest(userId: string, endpoint?: string): Promise<{ sent: number }> {
    if (!this.sender.isAvailable()) throw pushUnavailable();
    const targets = await this.prisma.pushSubscription.findMany({
      where: { userId, ...(endpoint ? { endpoint } : {}), ...LIVE_SESSION_PUSH_FILTER },
      select: { id: true, endpoint: true, p256dh: true, auth: true },
    });
    if (targets.length === 0) throw pushNoDevice();

    let sent = 0;
    let gone = 0;
    for (const target of targets) {
      try {
        if ((await this.sender.send(target, TEST_PUSH)) === 'gone') {
          gone += 1;
          await this.prisma.pushSubscription.deleteMany({ where: { id: target.id } });
        } else {
          sent += 1;
        }
      } catch (error: unknown) {
        this.logger.warn(`A test push could not be sent: ${String(error)}`);
      }
    }
    if (sent > 0) return { sent };
    if (gone === targets.length) throw pushNoDevice();
    throw pushTestFailed();
  }

  /** Keeps the newest few browsers per person. */
  private async trim(userId: string): Promise<void> {
    const extra = await this.prisma.pushSubscription.findMany({
      where: { userId },
      orderBy: { lastUsedAt: 'desc' },
      skip: RULES.maxPushSubscriptionsPerUser,
      select: { id: true },
    });
    if (extra.length > 0) {
      await this.prisma.pushSubscription.deleteMany({
        where: { id: { in: extra.map((row) => row.id) } },
      });
    }
  }
}
