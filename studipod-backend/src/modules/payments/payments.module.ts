import { Module } from '@nestjs/common';
import { AdminBellModule } from '../admin/bell/admin-bell.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { BillingCheckout } from './billing-checkout.service';
import { BillingNotices } from './billing-notices.service';
import { BillingSync } from './billing-sync.service';
import { StripeWebhooksController } from './stripe-webhooks.controller';
import { StripeWebhooks } from './stripe-webhooks.service';

/**
 * Stripe Checkout, the Customer Portal, refunds' records and the verified webhook that keeps
 * subscriptions, invoices, payments and refunds in step. See README.md.
 */
@Module({
  imports: [SubscriptionsModule, NotificationsModule, AdminBellModule],
  controllers: [StripeWebhooksController],
  providers: [BillingNotices, BillingSync, StripeWebhooks, BillingCheckout],
  exports: [SubscriptionsModule, BillingNotices, BillingSync, StripeWebhooks, BillingCheckout],
})
export class PaymentsModule {}
