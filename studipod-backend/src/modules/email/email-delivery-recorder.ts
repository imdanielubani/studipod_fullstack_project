import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { deliveryKeyForEmail } from '../notifications/notification-catalogue';
import type { EmailMessage } from './email.service';

/** Errors that mean the address can't receive mail (SMTP 55x or an envelope error). */
export function isInvalidAddress(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { code, responseCode } = error as { code?: unknown; responseCode?: unknown };
  if (code === 'EENVELOPE') return true;
  return typeof responseCode === 'number' && [550, 551, 553].includes(responseCode);
}

/**
 * Writes every candidate email to the delivery log (admin Notifications › Delivery log): one
 * row when sending starts, then delivered or failed. Never the content. Logging problems
 * are logged and never stop the email.
 */
@Injectable()
export class EmailDeliveryRecorder {
  private readonly logger = new Logger(EmailDeliveryRecorder.name);

  constructor(private readonly prisma: PrismaService) {}

  async start(message: EmailMessage): Promise<string | null> {
    const tracking = message.tracking;
    if (!tracking || tracking.deliveryId) return null;
    try {
      const userId =
        tracking.userId ??
        (
          await this.prisma.user.findUnique({
            where: { email: message.to },
            select: { id: true },
          })
        )?.id ??
        null;
      const row = await this.prisma.notificationDelivery.create({
        data: {
          key: deliveryKeyForEmail(tracking.templateKey),
          channel: 'email',
          userId,
          status: 'sending',
          attempts: 1,
          lastTriedAt: new Date(),
          ref: tracking.ref ?? {},
        },
        select: { id: true },
      });
      return row.id;
    } catch (error: unknown) {
      this.logger.error(`An email delivery could not be logged: ${String(error)}`);
      return null;
    }
  }

  async finish(deliveryId: string | null, error?: unknown): Promise<void> {
    if (!deliveryId) return;
    try {
      await this.prisma.notificationDelivery.update({
        where: { id: deliveryId },
        data:
          error === undefined
            ? { status: 'delivered', reason: null }
            : {
                status: 'failed',
                reason: isInvalidAddress(error) ? 'invalid-address' : 'provider-error',
              },
      });
    } catch (logError: unknown) {
      this.logger.error(`An email delivery could not be updated: ${String(logError)}`);
    }
  }
}
