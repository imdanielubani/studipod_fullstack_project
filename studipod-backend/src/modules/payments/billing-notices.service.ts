import { Injectable, Logger } from '@nestjs/common';
import { NotificationsProducer } from '../../queues/producers/notifications.producer';
import { AdminBell } from '../admin/bell/admin-bell.service';
import type { NotificationKey } from '../notifications/notification-catalogue';
import { NotificationsService } from '../notifications/notifications.service';
import { formatBillingDay, formatUsd } from '../subscriptions/billing-money';
import {
  BILLING_NOTICES,
  BILLING_NOTIFICATION_KEYS as KEYS,
} from '../subscriptions/billing.constants';

/**
 * What billing tells people: candidates (in-app, push and email by their "Plan and payments"
 * preferences) about a failed payment, a receipt and a plan that ended; administrators with
 * billing.view (the header bell) about failed payments and refunds. Never fails the caller.
 */
@Injectable()
export class BillingNotices {
  private readonly logger = new Logger(BillingNotices.name);

  constructor(
    private readonly notifications: NotificationsService,
    private readonly producer: NotificationsProducer,
    private readonly bell: AdminBell,
  ) {}

  async paymentFailed(input: {
    readonly userId: string;
    readonly paymentId: string;
    readonly invoiceId: string;
    readonly planName: string;
    readonly amountCents: number;
    readonly graceEndsAt: Date | null;
    readonly personName: string;
  }): Promise<void> {
    await this.candidate(input.userId, KEYS.paymentFailed, {
      invoiceId: input.invoiceId,
      planName: input.planName,
      amount: formatUsd(input.amountCents),
      billingDate: input.graceEndsAt ? formatBillingDay(input.graceEndsAt) : '',
    });
    await this.safely('payment failed bell', () =>
      this.bell.notifyHolders('billing.view', {
        type: BILLING_NOTICES.paymentFailed,
        title: `Payment failed for ${input.personName}`,
        body: `${formatUsd(input.amountCents)} for ${input.planName}. Stripe will try again.`,
        link: `/billing/transactions/${input.paymentId}`,
      }),
    );
  }

  async receipt(input: {
    readonly userId: string;
    readonly invoiceId: string;
    readonly planName: string;
    readonly amountCents: number;
    readonly paidAt: Date;
  }): Promise<void> {
    await this.candidate(input.userId, KEYS.receipt, {
      invoiceId: input.invoiceId,
      planName: input.planName,
      amount: formatUsd(input.amountCents),
      billingDate: formatBillingDay(input.paidAt),
    });
  }

  async ended(input: {
    readonly userId: string;
    readonly planName: string;
    readonly endedAt: Date;
  }) {
    await this.candidate(input.userId, KEYS.ended, {
      planName: input.planName,
      billingDate: formatBillingDay(input.endedAt),
    });
  }

  async refunded(input: {
    readonly paymentId: string;
    readonly amountCents: number;
    readonly personName: string;
    readonly administratorName: string | null;
  }): Promise<void> {
    await this.safely('refund bell', () =>
      this.bell.notifyHolders('billing.view', {
        type: BILLING_NOTICES.refunded,
        title: `Refund of ${formatUsd(input.amountCents)} to ${input.personName}`,
        body: input.administratorName
          ? `Given by ${input.administratorName}.`
          : 'Given from the Stripe dashboard.',
        link: `/billing/transactions/${input.paymentId}`,
      }),
    );
  }

  private async candidate(
    userId: string,
    key: NotificationKey,
    data: Record<string, string>,
  ): Promise<void> {
    await this.safely(key, async () => {
      await this.notifications.create(userId, key, data);
      await this.producer.deliver({
        notificationKey: key,
        userId,
        ref: data,
      });
    });
  }

  private async safely(label: string, work: () => Promise<unknown>): Promise<void> {
    try {
      await work();
    } catch (error: unknown) {
      this.logger.error(
        `Billing notice "${label}" not sent: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
