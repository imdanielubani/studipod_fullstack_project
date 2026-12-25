import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

// OpenAPI shapes for billing, shared by the candidate and admin routes. Amounts are US cents.

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-26T10:00:00.000Z';

export class PriceDoc {
  @ApiProperty({ example: 999, description: 'US cents.' }) amountCents!: number;
  @ApiProperty({ example: 'usd', enum: ['usd'] }) currency!: string;
}

class PlanPricesDoc {
  @ApiProperty({ type: PriceDoc, nullable: true }) month!: PriceDoc | null;
  @ApiProperty({ type: PriceDoc, nullable: true }) year!: PriceDoc | null;
}

export class PlanLimitsDoc {
  @ApiProperty({ example: 5, nullable: true, description: 'Null: unlimited.' })
  partnerRequestsPerWeek!: number | null;
  @ApiProperty({ example: 0, description: '0: can’t create a study group.' })
  studyGroupsMax!: number;
  @ApiProperty({ example: 60, nullable: true, description: 'Null: unlimited (fair use).' })
  videoMinutesPerMonth!: number | null;
  @ApiProperty({ example: null, nullable: true }) videoFairUseHours!: number | null;
  @ApiProperty({ example: false }) prioritySupport!: boolean;
  @ApiProperty({ example: null, nullable: true, description: 'Null: not included.' })
  groupMockSize!: number | null;
  @ApiProperty({ example: false }) examinerPractice!: boolean;
}

export class PlanDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'plus' }) key!: string;
  @ApiProperty({ example: 'Plus' }) name!: string;
  @ApiProperty({ example: 'For preparing seriously with partners' }) description!: string;
  @ApiProperty({ example: 'Most popular', nullable: true }) badge!: string | null;
  @ApiProperty({ example: null, nullable: true }) comingSoonLabel!: string | null;
  @ApiProperty({ example: 1 }) position!: number;
  @ApiProperty({ example: true }) isVisible!: boolean;
  @ApiProperty({ example: false, description: 'The plan everyone has without paying.' })
  isDefault!: boolean;
  @ApiProperty({ example: true }) forSale!: boolean;
  @ApiProperty({ type: PlanPricesDoc }) prices!: PlanPricesDoc;
  @ApiProperty({ example: 2400, nullable: true }) yearlySavingCents!: number | null;
  @ApiProperty({ example: 20, nullable: true }) yearlySavingPercent!: number | null;
  @ApiProperty({ type: PlanLimitsDoc }) limits!: PlanLimitsDoc;
  @ApiProperty({ type: [String], example: ['Unlimited partner requests'] }) features!: string[];
}

export class PublicBillingSettingsDoc {
  @ApiProperty({ example: 'usd', enum: ['usd'] }) currency!: string;
  @ApiProperty({ example: true }) showYearly!: boolean;
  @ApiProperty({ example: 0 }) trialDays!: number;
  @ApiProperty({ example: false, description: 'False until Stripe keys are set.' })
  paymentsEnabled!: boolean;
  @ApiProperty({ example: 'billing@studipod.com' }) supportEmail!: string;
}

export class PublicPlansDoc {
  @ApiProperty({ type: [PlanDoc] }) plans!: PlanDoc[];
  @ApiProperty({ type: PublicBillingSettingsDoc }) settings!: PublicBillingSettingsDoc;
}

class CandidateSubscriptionDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'active' }) status!: string;
  @ApiProperty({ example: 'month', enum: ['month', 'year'] }) interval!: string;
  @ApiProperty({ example: 999 }) amountCents!: number;
  @ApiProperty({ example: 'usd' }) currency!: string;
  @ApiProperty({ example: AT, nullable: true }) currentPeriodEnd!: string | null;
  @ApiProperty({ example: false }) cancelAtPeriodEnd!: boolean;
  @ApiProperty({ example: null, nullable: true }) trialEnd!: string | null;
  @ApiProperty({ example: null, nullable: true }) pastDueSince!: string | null;
  @ApiProperty({ example: null, nullable: true }) graceEndsAt!: string | null;
  @ApiProperty({ example: AT }) startedAt!: string;
}

class ComplimentaryDoc {
  @ApiProperty({ example: AT, nullable: true }) expiresAt!: string | null;
  @ApiProperty({ example: 'Thank you for testing StudiPod' }) reason!: string;
}

class CountLimitDoc {
  @ApiProperty({ example: 1 }) used!: number;
  @ApiProperty({ example: 5, nullable: true }) limit!: number | null;
  @ApiProperty({ example: AT }) resetsAt!: string;
}

class GroupUsageDoc {
  @ApiProperty({ example: 0 }) used!: number;
  @ApiProperty({ example: 0 }) limit!: number;
}

class VideoUsageDoc {
  @ApiProperty({ example: 0, description: 'Always 0: video calls aren’t counted yet.' })
  used!: number;
  @ApiProperty({ example: 60, nullable: true }) limit!: number | null;
  @ApiProperty({ example: null, nullable: true }) fairUseHours!: number | null;
  @ApiProperty({ example: AT }) resetsAt!: string;
  @ApiProperty({ example: false }) tracked!: boolean;
}

class UsageDoc {
  @ApiProperty({ type: CountLimitDoc }) partnerRequests!: CountLimitDoc;
  @ApiProperty({ type: GroupUsageDoc }) studyGroups!: GroupUsageDoc;
  @ApiProperty({ type: VideoUsageDoc }) videoMinutes!: VideoUsageDoc;
}

export class MyBillingDoc {
  @ApiProperty({ type: PlanDoc }) plan!: PlanDoc;
  @ApiProperty({ example: 'default', enum: ['default', 'subscription', 'complimentary'] })
  source!: string;
  @ApiProperty({ type: CandidateSubscriptionDoc, nullable: true })
  subscription!: CandidateSubscriptionDoc | null;
  @ApiProperty({ type: ComplimentaryDoc, nullable: true }) complimentary!: ComplimentaryDoc | null;
  @ApiProperty({ type: UsageDoc }) usage!: UsageDoc;
  @ApiProperty({ example: false }) hasCustomer!: boolean;
  @ApiProperty({ type: [String], example: [] }) waitlistPlanKeys!: string[];
  @ApiProperty({ type: PublicBillingSettingsDoc }) settings!: PublicBillingSettingsDoc;
}

export class CheckoutSyncDoc extends MyBillingDoc {
  @ApiProperty({ example: 'complete', nullable: true }) checkoutStatus!: string | null;
}

export class RedirectDoc {
  @ApiProperty({ example: 'https://checkout.stripe.com/c/pay/cs_test_123' }) url!: string;
}

export class InvoiceRowDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'SP-0042', nullable: true }) number!: string | null;
  @ApiProperty({ example: 'paid' }) status!: string;
  @ApiProperty({ example: 999 }) amountDueCents!: number;
  @ApiProperty({ example: 999 }) amountPaidCents!: number;
  @ApiProperty({ example: 'usd' }) currency!: string;
  @ApiProperty({ example: AT }) issuedAt!: string;
  @ApiProperty({ example: AT, nullable: true }) paidAt!: string | null;
  @ApiProperty({ example: 'https://invoice.stripe.com/i/acct_1/test', nullable: true })
  hostedInvoiceUrl!: string | null;
  @ApiProperty({ example: 'https://pay.stripe.com/invoice/acct_1/test/pdf', nullable: true })
  invoicePdfUrl!: string | null;
}

export class CandidateInvoiceDoc extends InvoiceRowDoc {
  @ApiProperty({ example: 0 }) amountRefundedCents!: number;
  @ApiProperty({ example: AT, nullable: true }) periodStart!: string | null;
  @ApiProperty({ example: AT, nullable: true }) periodEnd!: string | null;
  @ApiProperty({ example: 'Plus', nullable: true }) planName!: string | null;
}

export class CandidateInvoicePageDoc {
  @ApiProperty({ type: [CandidateInvoiceDoc] }) items!: CandidateInvoiceDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ example: 3 }) total!: number;
  @ApiProperty({ example: 1 }) totalPages!: number;
}

export class WaitlistDoc {
  @ApiProperty({ example: 'premium' }) planKey!: string;
  @ApiProperty({ example: true }) joined!: boolean;
}

export class WebhookReceivedDoc {
  @ApiProperty({ example: true }) received!: boolean;
  @ApiPropertyOptional({ example: false, description: 'Already processed: nothing applied.' })
  duplicate?: boolean;
}
