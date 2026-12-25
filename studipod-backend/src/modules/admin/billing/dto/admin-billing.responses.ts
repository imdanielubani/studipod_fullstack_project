import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  InvoiceRowDoc,
  PlanDoc,
  PlanLimitsDoc,
} from '../../../subscriptions/dto/billing.responses';

// OpenAPI shapes for admin Billing. Amounts are US cents.

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-26T10:00:00.000Z';

class UserRefDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Amara Nwosu' }) fullName!: string;
  @ApiProperty({ example: 'amara@example.com' }) email!: string;
  @ApiProperty({ example: null, nullable: true }) photoUrl!: string | null;
}

class PlanRefDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Plus' }) name!: string;
}

export class StripeStatusDoc {
  @ApiProperty({ example: false }) connected!: boolean;
  @ApiProperty({ example: null, nullable: true, enum: ['test', 'live'] }) mode!: string | null;
  @ApiProperty({ example: false }) secretKeySet!: boolean;
  @ApiProperty({ example: false }) webhookSecretSet!: boolean;
  @ApiProperty({ example: 'https://api.studipod.com/api/v1/payments/stripe/webhook' })
  webhookUrl!: string;
  @ApiProperty({ example: null, nullable: true }) lastEventAt!: string | null;
}

export class TransactionRowDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'payment', enum: ['payment', 'refund'] }) type!: string;
  @ApiProperty({ type: UserRefDoc, nullable: true }) user!: UserRefDoc | null;
  @ApiProperty({ example: 999 }) amountCents!: number;
  @ApiProperty({ example: 'usd' }) currency!: string;
  @ApiProperty({ example: 'succeeded' }) status!: string;
  @ApiProperty({ example: 'Plus, monthly' }) description!: string;
  @ApiProperty({ example: AT }) occurredAt!: string;
  @ApiProperty({ example: ID }) paymentId!: string;
}

class MonthDoc {
  @ApiProperty({ example: '2026-12' }) month!: string;
  @ApiProperty({ example: 19980 }) revenueCents!: number;
  @ApiProperty({ example: 0 }) refundsCents!: number;
}

export class BillingOverviewDoc {
  @ApiProperty({ example: AT }) generatedAt!: string;
  @ApiProperty({ example: 'usd' }) currency!: string;
  @ApiProperty({ example: 19980, description: 'Yearly prices count a twelfth.' }) mrrCents!: number;
  @ApiProperty({ example: 20 }) activeSubscriptions!: number;
  @ApiProperty({ example: 2 }) trialing!: number;
  @ApiProperty({ example: 1 }) pastDue!: number;
  @ApiProperty({ example: 4 }) newThisMonth!: number;
  @ApiProperty({ example: 1 }) cancelledThisMonth!: number;
  @ApiProperty({ example: 39960 }) revenueThisMonthCents!: number;
  @ApiProperty({ example: 0 }) refundsThisMonthCents!: number;
  @ApiProperty({ example: 1 }) failedPaymentsThisMonth!: number;
  @ApiProperty({ type: [MonthDoc] }) revenueByMonth!: MonthDoc[];
  @ApiProperty({ type: [TransactionRowDoc] }) recentTransactions!: TransactionRowDoc[];
  @ApiProperty({ type: StripeStatusDoc }) stripe!: StripeStatusDoc;
}

class StripeIdsDoc {
  @ApiProperty({ example: 'prod_123', nullable: true }) productId!: string | null;
  @ApiProperty({ example: 'price_123', nullable: true }) monthPriceId!: string | null;
  @ApiProperty({ example: 'price_456', nullable: true }) yearPriceId!: string | null;
  @ApiProperty({ example: true }) synced!: boolean;
}

class PriceHistoryDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'month' }) interval!: string;
  @ApiProperty({ example: 999 }) amountCents!: number;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ example: null, nullable: true }) archivedAt!: string | null;
  @ApiProperty({ example: null, nullable: true }) stripePriceId!: string | null;
}

export class AdminPlanDoc extends PlanDoc {
  @ApiProperty({ type: StripeIdsDoc }) stripe!: StripeIdsDoc;
  @ApiProperty({ example: 20 }) activeSubscribers!: number;
  @ApiProperty({ example: 3 }) complimentaryUsers!: number;
  @ApiProperty({ example: 0 }) waitlistCount!: number;
  @ApiProperty({ type: [PriceHistoryDoc] }) priceHistory!: PriceHistoryDoc[];
  @ApiProperty({ example: AT }) updatedAt!: string;
}

export class AdminPlanListDoc {
  @ApiProperty({ type: [AdminPlanDoc] }) items!: AdminPlanDoc[];
}

export class SubscriptionRowDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ type: UserRefDoc, nullable: true }) user!: UserRefDoc | null;
  @ApiProperty({ type: PlanRefDoc }) plan!: PlanRefDoc;
  @ApiProperty({ example: 'active' }) status!: string;
  @ApiProperty({ example: 'month' }) interval!: string;
  @ApiProperty({ example: 999 }) amountCents!: number;
  @ApiProperty({ example: 'usd' }) currency!: string;
  @ApiProperty({ example: AT, nullable: true }) currentPeriodEnd!: string | null;
  @ApiProperty({ example: false }) cancelAtPeriodEnd!: boolean;
  @ApiProperty({ example: AT }) startedAt!: string;
  @ApiProperty({ example: null, nullable: true }) endedAt!: string | null;
  @ApiProperty({ example: 'sub_123' }) stripeSubscriptionId!: string;
}

class SubscriptionCountsDoc {
  @ApiProperty({ example: 24 }) all!: number;
  @ApiProperty({ example: 20 }) active!: number;
  @ApiProperty({ example: 2 }) trialing!: number;
  @ApiProperty({ example: 1 }) past_due!: number;
  @ApiProperty({ example: 1 }) canceled!: number;
}

export class SubscriptionPageDoc {
  @ApiProperty({ type: [SubscriptionRowDoc] }) items!: SubscriptionRowDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ example: 24 }) total!: number;
  @ApiProperty({ example: 2 }) totalPages!: number;
  @ApiProperty({ type: SubscriptionCountsDoc }) counts!: SubscriptionCountsDoc;
}

class TimelineDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'started' }) kind!: string;
  @ApiProperty({ example: null, nullable: true }) note!: string | null;
  @ApiProperty({ example: null, nullable: true }) administratorName!: string | null;
  @ApiProperty({ example: AT }) createdAt!: string;
}

export class SubscriptionDetailDoc extends SubscriptionRowDoc {
  @ApiProperty({ example: null, nullable: true }) canceledAt!: string | null;
  @ApiProperty({ example: null, nullable: true }) trialEnd!: string | null;
  @ApiProperty({ example: null, nullable: true }) pastDueSince!: string | null;
  @ApiProperty({ example: null, nullable: true }) graceEndsAt!: string | null;
  @ApiProperty({ type: [TimelineDoc] }) timeline!: TimelineDoc[];
  @ApiProperty({ type: [InvoiceRowDoc] }) invoices!: InvoiceRowDoc[];
}

export class TransactionPageDoc {
  @ApiProperty({ type: [TransactionRowDoc] }) items!: TransactionRowDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ example: 3 }) total!: number;
  @ApiProperty({ example: 1 }) totalPages!: number;
}

class RefundRowDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 500 }) amountCents!: number;
  @ApiProperty({ example: 'succeeded' }) status!: string;
  @ApiProperty({ example: 'Charged twice', nullable: true }) reason!: string | null;
  @ApiProperty({ example: 'Ada Lovelace', nullable: true }) administratorName!: string | null;
  @ApiProperty({ example: AT }) createdAt!: string;
}

export class PaymentDetailDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ type: UserRefDoc, nullable: true }) user!: UserRefDoc | null;
  @ApiProperty({ example: 999 }) amountCents!: number;
  @ApiProperty({ example: 0 }) amountRefundedCents!: number;
  @ApiProperty({ example: 999 }) refundableCents!: number;
  @ApiProperty({ example: 'usd' }) currency!: string;
  @ApiProperty({ example: 'succeeded' }) status!: string;
  @ApiProperty({ example: null, nullable: true }) failureMessage!: string | null;
  @ApiProperty({ example: 'visa', nullable: true }) cardBrand!: string | null;
  @ApiProperty({ example: '4242', nullable: true }) cardLast4!: string | null;
  @ApiProperty({ example: AT }) occurredAt!: string;
  @ApiProperty({ example: 'pi_123', nullable: true }) stripePaymentIntentId!: string | null;
  @ApiProperty({ type: InvoiceRowDoc, nullable: true }) invoice!: InvoiceRowDoc | null;
  @ApiProperty({ example: ID, nullable: true }) subscriptionId!: string | null;
  @ApiProperty({ example: 'Plus', nullable: true }) planName!: string | null;
  @ApiProperty({ example: 'Plus, monthly' }) description!: string;
  @ApiProperty({ type: [RefundRowDoc] }) refunds!: RefundRowDoc[];
}

export class BillingChallengeDoc {
  @ApiProperty({ example: ID }) challengeId!: string;
  @ApiProperty({ example: 'a***@studipod.com' }) maskedEmail!: string;
  @ApiProperty({ example: AT }) codeExpiresAt!: string;
  @ApiProperty({ example: AT }) resendAvailableAt!: string;
}

export class BillingChallengeStartDoc {
  @ApiProperty({ type: BillingChallengeDoc }) challenge!: BillingChallengeDoc;
}

class MatrixPlanDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'free' }) key!: string;
  @ApiProperty({ example: 'Free' }) name!: string;
  @ApiProperty({ example: true }) isDefault!: boolean;
  @ApiProperty({ type: PlanLimitsDoc }) limits!: PlanLimitsDoc;
}

export class EntitlementsMatrixDoc {
  @ApiProperty({ type: [MatrixPlanDoc] }) plans!: MatrixPlanDoc[];
}

export class OverrideRowDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ type: UserRefDoc, nullable: true }) user!: UserRefDoc | null;
  @ApiProperty({ type: PlanRefDoc }) plan!: PlanRefDoc;
  @ApiProperty({ example: 'Thank you for testing StudiPod' }) reason!: string;
  @ApiProperty({ example: AT }) startsAt!: string;
  @ApiProperty({ example: AT, nullable: true }) expiresAt!: string | null;
  @ApiProperty({ example: null, nullable: true }) endedAt!: string | null;
  @ApiProperty({ example: 'Ada Lovelace', nullable: true }) grantedByName!: string | null;
  @ApiProperty({ example: 'active', enum: ['active', 'expired', 'ended'] }) status!: string;
}

export class OverridePageDoc {
  @ApiProperty({ type: [OverrideRowDoc] }) items!: OverrideRowDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ example: 3 }) total!: number;
  @ApiProperty({ example: 1 }) totalPages!: number;
}

class UserPlanRefDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'plus' }) key!: string;
  @ApiProperty({ example: 'Plus' }) name!: string;
}

export class UserBillingDoc {
  @ApiProperty({ type: UserPlanRefDoc }) plan!: UserPlanRefDoc;
  @ApiProperty({ example: 'complimentary', enum: ['default', 'subscription', 'complimentary'] })
  source!: string;
  @ApiProperty({ type: SubscriptionRowDoc, nullable: true })
  subscription!: SubscriptionRowDoc | null;
  @ApiProperty({ type: OverrideRowDoc, nullable: true }) complimentary!: OverrideRowDoc | null;
  @ApiProperty({ type: [OverrideRowDoc] }) overrides!: OverrideRowDoc[];
  @ApiProperty({ type: [TransactionRowDoc] }) recentPayments!: TransactionRowDoc[];
}

class BillingSettingsFieldsDoc {
  @ApiProperty({ example: 'usd' }) currency!: string;
  @ApiProperty({ example: true, description: 'Everyone pays in US dollars.' })
  currencyFixed!: boolean;
  @ApiProperty({ example: 0 }) trialDays!: number;
  @ApiProperty({ example: 7 }) gracePeriodDays!: number;
  @ApiProperty({ example: 'STUDIPOD' }) statementDescriptor!: string;
  @ApiProperty({ example: true }) showYearly!: boolean;
  @ApiProperty({ example: '' }) supportEmail!: string;
  @ApiPropertyOptional({ example: AT, nullable: true }) updatedAt!: string | null;
}

export class BillingSettingsDoc {
  @ApiProperty({ type: BillingSettingsFieldsDoc }) settings!: BillingSettingsFieldsDoc;
  @ApiProperty({ type: StripeStatusDoc }) stripe!: StripeStatusDoc;
}
