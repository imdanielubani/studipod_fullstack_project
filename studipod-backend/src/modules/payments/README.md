# Payments

**Status:** built.

**Responsibility:** Stripe Checkout and the Customer Portal (card details stay with Stripe),
the Stripe webhook, and keeping the billing tables in step with Stripe.

- `billing-checkout.service.ts`: starts Checkout, opens the Customer Portal, and syncs a finished
  Checkout session for the success page so it doesn't wait for the webhook.
- `stripe-webhooks.controller.ts` / `stripe-webhooks.service.ts`: `POST /api/v1/payments/stripe/webhook`.
  The signature is checked with `STRIPE_WEBHOOK_SECRET` against the raw body (kept by a route
  hook in `bootstrap.ts`). Each event is recorded by its id in `billing_webhook_events`: one
  already processed is acknowledged and skipped; a failure is recorded and answered with an
  error so Stripe sends it again. `STRIPE_EVENT_TYPES` lists the events to select in Stripe.
- `billing-sync.service.ts`: applies subscriptions (an older event never overwrites a newer one),
  invoices, payments, charges and refunds, then refreshes the candidate's plan.
- `stripe-event-parsers.ts`: reads both the newer and the older Stripe API layouts.
- `billing-notices.service.ts`: candidate notices (receipt, payment failed, plan ended) and admin
  bell notices (payment failed, refund).

**Owns:** customers, subscriptions and their timeline, invoices, payments, refunds and the
webhook event log. Stripe is the system of record for paid plans.

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
