import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { NOTIFICATION_RULES as RULES } from '../notifications/notifications.constants';
import { pushUnavailable } from '../notifications/notifications.errors';
import { PushSender } from './push-sender';

export interface PushSubscriptionInput {
  readonly endpoint: string;
  readonly keys: { readonly p256dh: string; readonly auth: string };
}

/** Browser push subscriptions: one row per browser (endpoint), owned by the signed-in person. */
@Injectable()
export class PushSubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: PushSender,
  ) {}

  /** Saves (or takes over) this browser's subscription. 409 when push isn't set up. */
  async subscribe(
    userId: string,
    input: PushSubscriptionInput,
    userAgent: string | null,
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
        lastUsedAt: now,
      },
      update: {
        userId,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        userAgent,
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
