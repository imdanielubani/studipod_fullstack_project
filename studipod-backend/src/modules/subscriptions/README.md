# Subscriptions

**Status:** built.

**Responsibility:** Plans and prices (edited in the admin dashboard), billing settings, and the
plan in force for each candidate with its limits.

- Everyone pays in US dollars (`BILLING_CURRENCY`), whatever their country.
- `billing-plans.service.ts`: plans in order; creates the Stripe product and prices when needed.
  A new price replaces the old one: the old one is archived, people already paying it keep it.
- `billing-entitlements.service.ts`: the plan in force (a paid subscription, kept while past due
  within the grace period, or a complimentary plan from the StudiPod team, the higher of the two;
  otherwise the default Free plan). Find partners (requests a week) and Study groups (groups a
  candidate can create) read their limits from it. Keeps `users.plan` (FREE, or PLUS for any other
  plan) in step, also hourly for plans that lapsed.
- `billing-seed.sync.ts`: adds Free, Plus and Premium when there are no plans, with Free's weekly
  requests taken from Matching. The same first time, candidates set to Plus before billing keep
  it as a complimentary plan with no end date.
- The Free plan's weekly partner requests are also the Matching weekly request limit; changing
  either changes both.

**Owns:** plans, plan features, prices, billing settings, complimentary plans and plan waitlists.

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
