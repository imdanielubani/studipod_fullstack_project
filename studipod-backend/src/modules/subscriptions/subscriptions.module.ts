import { Module } from '@nestjs/common';
import { StripeModule } from '../../integrations/stripe/stripe.module';
import { MatchingModule } from '../matching/matching.module';
import { BillingEntitlements } from './billing-entitlements.service';
import { BillingPlans } from './billing-plans.service';
import { BillingSeedSync } from './billing-seed.sync';
import { BillingSettingsService } from './billing-settings.service';

/**
 * Plans, their prices and limits, billing settings and which plan each candidate has (paid,
 * complimentary or Free). Find partners and Study groups read limits from here. See README.md.
 */
@Module({
  imports: [StripeModule, MatchingModule],
  providers: [BillingSettingsService, BillingPlans, BillingEntitlements, BillingSeedSync],
  exports: [
    StripeModule,
    BillingSettingsService,
    BillingPlans,
    BillingEntitlements,
    BillingSeedSync,
  ],
})
export class SubscriptionsModule {}
