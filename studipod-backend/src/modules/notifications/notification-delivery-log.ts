import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type {
  DeliveryReason,
  DeliveryStatus,
  NotificationChannel,
} from './notifications.constants';

export interface DeliveryStart {
  readonly key: string;
  readonly channel: NotificationChannel;
  readonly userId: string | null;
  readonly ref: Readonly<Record<string, string>>;
  readonly status?: DeliveryStatus;
  readonly reason?: DeliveryReason | null;
}

/**
 * The delivery log (admin Notifications › Delivery log): one row per message and channel,
 * with the ids that explain it and never the content. Writing it never fails the caller.
 */
@Injectable()
export class NotificationDeliveryLog {
  private readonly logger = new Logger(NotificationDeliveryLog.name);

  constructor(private readonly prisma: PrismaService) {}

  async open(start: DeliveryStart): Promise<string | null> {
    try {
      const row = await this.prisma.notificationDelivery.create({
        data: {
          key: start.key,
          channel: start.channel,
          userId: start.userId,
          status: start.status ?? 'sending',
          reason: start.reason ?? null,
          attempts: start.status === 'skipped' ? 0 : 1,
          lastTriedAt: new Date(),
          ref: start.ref,
        },
        select: { id: true },
      });
      return row.id;
    } catch (error: unknown) {
      this.logger.error(`A delivery could not be logged: ${String(error)}`);
      return null;
    }
  }

  async update(
    id: string | null | undefined,
    change: {
      status: DeliveryStatus;
      reason?: DeliveryReason | null;
      tried?: boolean;
    },
  ): Promise<void> {
    if (!id) return;
    try {
      await this.prisma.notificationDelivery.update({
        where: { id },
        data: {
          status: change.status,
          reason: change.reason ?? null,
          ...(change.tried ? { attempts: { increment: 1 }, lastTriedAt: new Date() } : {}),
        },
      });
    } catch (error: unknown) {
      this.logger.error(`A delivery could not be updated: ${String(error)}`);
    }
  }
}
