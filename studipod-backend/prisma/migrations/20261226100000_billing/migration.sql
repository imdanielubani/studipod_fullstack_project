-- Billing: plans and prices (edited in admin Billing › Plans & pricing), Stripe customers,
-- subscriptions, invoices, payments, refunds, the webhook event log, settings, complimentary
-- plans, the waitlist and refund confirmation codes. Every amount is in US cents.

-- CreateEnum
CREATE TYPE "BillingInterval" AS ENUM ('MONTH', 'YEAR');

-- CreateEnum
CREATE TYPE "BillingSubscriptionStatus" AS ENUM ('INCOMPLETE', 'INCOMPLETE_EXPIRED', 'TRIALING', 'ACTIVE', 'PAST_DUE', 'UNPAID', 'CANCELED', 'PAUSED');

-- CreateEnum
CREATE TYPE "BillingInvoiceStatus" AS ENUM ('DRAFT', 'OPEN', 'PAID', 'VOID', 'UNCOLLECTIBLE');

-- CreateEnum
CREATE TYPE "BillingPaymentStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED');

-- CreateEnum
CREATE TYPE "BillingRefundStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'CANCELED');

-- CreateTable
CREATE TABLE "billing_plans" (
    "id" UUID NOT NULL,
    "key" VARCHAR(40) NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "description" VARCHAR(200) NOT NULL DEFAULT '',
    "badge" VARCHAR(40),
    "coming_soon_label" VARCHAR(60),
    "position" INTEGER NOT NULL DEFAULT 0,
    "is_visible" BOOLEAN NOT NULL DEFAULT true,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "partner_requests_per_week" INTEGER,
    "study_groups_max" INTEGER NOT NULL DEFAULT 0,
    "video_minutes_per_month" INTEGER,
    "video_fair_use_hours" INTEGER,
    "priority_support" BOOLEAN NOT NULL DEFAULT false,
    "group_mock_size" INTEGER,
    "examiner_practice" BOOLEAN NOT NULL DEFAULT false,
    "stripe_product_id" VARCHAR(80),
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "billing_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_plan_features" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "text" VARCHAR(120) NOT NULL,

    CONSTRAINT "billing_plan_features_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_plan_prices" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "interval" "BillingInterval" NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'usd',
    "stripe_price_id" VARCHAR(80),
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_plan_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_customers" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "stripe_customer_id" VARCHAR(80) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_subscriptions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "price_id" UUID,
    "stripe_subscription_id" VARCHAR(80) NOT NULL,
    "status" "BillingSubscriptionStatus" NOT NULL,
    "interval" "BillingInterval" NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'usd',
    "current_period_start" TIMESTAMPTZ(3),
    "current_period_end" TIMESTAMPTZ(3),
    "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
    "canceled_at" TIMESTAMPTZ(3),
    "ended_at" TIMESTAMPTZ(3),
    "trial_end" TIMESTAMPTZ(3),
    "past_due_since" TIMESTAMPTZ(3),
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_event_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "billing_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_subscription_events" (
    "id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "kind" VARCHAR(40) NOT NULL,
    "administrator_id" UUID,
    "note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_subscription_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_invoices" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "subscription_id" UUID,
    "stripe_invoice_id" VARCHAR(80) NOT NULL,
    "stripe_subscription_id" VARCHAR(80),
    "number" VARCHAR(60),
    "status" "BillingInvoiceStatus" NOT NULL,
    "amount_due_cents" INTEGER NOT NULL,
    "amount_paid_cents" INTEGER NOT NULL DEFAULT 0,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'usd',
    "hosted_invoice_url" VARCHAR(1000),
    "invoice_pdf_url" VARCHAR(1000),
    "period_start" TIMESTAMPTZ(3),
    "period_end" TIMESTAMPTZ(3),
    "issued_at" TIMESTAMPTZ(3) NOT NULL,
    "paid_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "billing_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_payments" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "invoice_id" UUID,
    "stripe_payment_intent_id" VARCHAR(80),
    "amount_cents" INTEGER NOT NULL,
    "amount_refunded_cents" INTEGER NOT NULL DEFAULT 0,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'usd',
    "status" "BillingPaymentStatus" NOT NULL,
    "failure_message" VARCHAR(300),
    "card_brand" VARCHAR(20),
    "card_last4" VARCHAR(4),
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "billing_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_refunds" (
    "id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "stripe_refund_id" VARCHAR(80) NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "status" "BillingRefundStatus" NOT NULL,
    "reason" VARCHAR(500),
    "administrator_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "billing_refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_webhook_events" (
    "id" VARCHAR(80) NOT NULL,
    "type" VARCHAR(80) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(3),
    "error" VARCHAR(500),

    CONSTRAINT "billing_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_settings" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "trial_days" INTEGER NOT NULL DEFAULT 0,
    "grace_period_days" INTEGER NOT NULL DEFAULT 7,
    "statement_descriptor" VARCHAR(22) NOT NULL DEFAULT 'STUDIPOD',
    "show_yearly" BOOLEAN NOT NULL DEFAULT true,
    "support_email" VARCHAR(254) NOT NULL DEFAULT '',
    "updated_by_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "billing_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_overrides" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3),
    "ended_at" TIMESTAMPTZ(3),
    "ended_by_id" UUID,
    "granted_by_id" UUID,
    "granted_by_name" VARCHAR(201),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_waitlist" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_waitlist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_challenges" (
    "id" UUID NOT NULL,
    "administrator_id" UUID NOT NULL,
    "purpose" VARCHAR(40) NOT NULL,
    "payload" JSONB NOT NULL,
    "code_digest" VARCHAR(128) NOT NULL,
    "code_expires_at" TIMESTAMPTZ(3) NOT NULL,
    "resend_available_at" TIMESTAMPTZ(3) NOT NULL,
    "resend_count" SMALLINT NOT NULL DEFAULT 0,
    "attempts_remaining" SMALLINT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "consumed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "billing_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "billing_plans_key_key" ON "billing_plans"("key");

-- CreateIndex
CREATE UNIQUE INDEX "billing_plans_stripe_product_id_key" ON "billing_plans"("stripe_product_id");

-- CreateIndex
CREATE INDEX "billing_plans_position_idx" ON "billing_plans"("position");

-- CreateIndex
CREATE INDEX "billing_plan_features_plan_id_position_idx" ON "billing_plan_features"("plan_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "billing_plan_prices_stripe_price_id_key" ON "billing_plan_prices"("stripe_price_id");

-- CreateIndex
CREATE INDEX "billing_plan_prices_plan_id_interval_archived_at_idx" ON "billing_plan_prices"("plan_id", "interval", "archived_at");

-- CreateIndex
CREATE UNIQUE INDEX "billing_customers_user_id_key" ON "billing_customers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "billing_customers_stripe_customer_id_key" ON "billing_customers"("stripe_customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "billing_subscriptions_stripe_subscription_id_key" ON "billing_subscriptions"("stripe_subscription_id");

-- CreateIndex
CREATE INDEX "billing_subscriptions_user_id_status_idx" ON "billing_subscriptions"("user_id", "status");

-- CreateIndex
CREATE INDEX "billing_subscriptions_status_created_at_idx" ON "billing_subscriptions"("status", "created_at");

-- CreateIndex
CREATE INDEX "billing_subscription_events_subscription_id_created_at_idx" ON "billing_subscription_events"("subscription_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "billing_invoices_stripe_invoice_id_key" ON "billing_invoices"("stripe_invoice_id");

-- CreateIndex
CREATE INDEX "billing_invoices_user_id_issued_at_idx" ON "billing_invoices"("user_id", "issued_at");

-- CreateIndex
CREATE INDEX "billing_invoices_status_issued_at_idx" ON "billing_invoices"("status", "issued_at");

-- CreateIndex
CREATE UNIQUE INDEX "billing_payments_invoice_id_key" ON "billing_payments"("invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "billing_payments_stripe_payment_intent_id_key" ON "billing_payments"("stripe_payment_intent_id");

-- CreateIndex
CREATE INDEX "billing_payments_status_occurred_at_idx" ON "billing_payments"("status", "occurred_at");

-- CreateIndex
CREATE INDEX "billing_payments_user_id_occurred_at_idx" ON "billing_payments"("user_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "billing_refunds_stripe_refund_id_key" ON "billing_refunds"("stripe_refund_id");

-- CreateIndex
CREATE INDEX "billing_refunds_payment_id_idx" ON "billing_refunds"("payment_id");

-- CreateIndex
CREATE INDEX "billing_refunds_created_at_idx" ON "billing_refunds"("created_at");

-- CreateIndex
CREATE INDEX "billing_webhook_events_received_at_idx" ON "billing_webhook_events"("received_at");

-- CreateIndex
CREATE INDEX "billing_overrides_user_id_ended_at_idx" ON "billing_overrides"("user_id", "ended_at");

-- CreateIndex
CREATE INDEX "billing_overrides_expires_at_idx" ON "billing_overrides"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "billing_waitlist_plan_id_user_id_key" ON "billing_waitlist"("plan_id", "user_id");

-- CreateIndex
CREATE INDEX "billing_challenges_administrator_id_consumed_at_idx" ON "billing_challenges"("administrator_id", "consumed_at");

-- AddForeignKey
ALTER TABLE "billing_plan_features" ADD CONSTRAINT "billing_plan_features_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "billing_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_plan_prices" ADD CONSTRAINT "billing_plan_prices_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "billing_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_customers" ADD CONSTRAINT "billing_customers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_subscriptions" ADD CONSTRAINT "billing_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_subscriptions" ADD CONSTRAINT "billing_subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "billing_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_subscriptions" ADD CONSTRAINT "billing_subscriptions_price_id_fkey" FOREIGN KEY ("price_id") REFERENCES "billing_plan_prices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_subscription_events" ADD CONSTRAINT "billing_subscription_events_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "billing_subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_invoices" ADD CONSTRAINT "billing_invoices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_invoices" ADD CONSTRAINT "billing_invoices_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "billing_subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "billing_invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_refunds" ADD CONSTRAINT "billing_refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "billing_payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_overrides" ADD CONSTRAINT "billing_overrides_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_overrides" ADD CONSTRAINT "billing_overrides_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "billing_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_waitlist" ADD CONSTRAINT "billing_waitlist_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "billing_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_waitlist" ADD CONSTRAINT "billing_waitlist_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_challenges" ADD CONSTRAINT "billing_challenges_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- One plan is the one everyone has without paying.
CREATE UNIQUE INDEX "billing_plans_one_default_key" ON "billing_plans" ("is_default") WHERE "is_default";
