import { Module } from '@nestjs/common';
import { CloudflareR2Module } from '../../../integrations/cloudflare-r2/cloudflare-r2.module';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { EmailModule } from '../../email/email.module';
import { MatchingModule } from '../../matching/matching.module';
import { PaymentsModule } from '../../payments/payments.module';
import { SubscriptionsModule } from '../../subscriptions/subscriptions.module';
import { AdminModule } from '../admin.module';
import { AdminBillingEntitlementsService } from './admin-billing-entitlements.service';
import { AdminBillingPlansService } from './admin-billing-plans.service';
import { AdminBillingTransactionsService } from './admin-billing-transactions.service';
import { AdminBillingController } from './admin-billing.controller';
import { AdminBillingService } from './admin-billing.service';

/** Sidebar › Billing in the admin dashboard, and the Plan card on a user's profile. */
@Module({
  imports: [
    AuthenticationModule,
    AdminModule,
    CloudflareR2Module,
    EmailModule,
    MatchingModule,
    PaymentsModule,
    SubscriptionsModule,
  ],
  controllers: [AdminBillingController],
  providers: [
    AdminBillingService,
    AdminBillingPlansService,
    AdminBillingTransactionsService,
    AdminBillingEntitlementsService,
  ],
  exports: [AdminBillingService, AdminBillingEntitlementsService],
})
export class AdminBillingModule {}
