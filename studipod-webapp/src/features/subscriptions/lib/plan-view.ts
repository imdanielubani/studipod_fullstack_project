import type {
  BillingInterval,
  BillingMe,
  BillingSync,
  BillingUsage,
  PlanLimits,
  PlanView,
  PriceView,
} from '../api/contract';

/** What the current plan card says, worked out from `GET /billing/me`. */
export type PlanStatus =
  | { kind: 'free' }
  | { kind: 'complimentary'; expiresAt: string | null }
  | { kind: 'active'; interval: BillingInterval; amountCents: number; renewsAt: string | null }
  | {
      kind: 'trialing';
      interval: BillingInterval;
      amountCents: number;
      trialEndsAt: string | null;
    }
  | { kind: 'pastDue'; amountCents: number; graceEndsAt: string | null }
  | { kind: 'cancelling'; endsAt: string | null }
  /** Checkout was started but the first payment hasn't gone through yet. */
  | { kind: 'incomplete' };

export function planStatusOf({
  source,
  subscription,
  complimentary,
}: Pick<BillingMe, 'source' | 'subscription' | 'complimentary'>): PlanStatus {
  if (source === 'complimentary') {
    return { kind: 'complimentary', expiresAt: complimentary?.expiresAt ?? null };
  }
  if (!subscription) return { kind: 'free' };
  const { status, interval, amountCents } = subscription;
  if (status === 'past_due' || status === 'unpaid') {
    return { kind: 'pastDue', amountCents, graceEndsAt: subscription.graceEndsAt };
  }
  if (status === 'incomplete') return { kind: 'incomplete' };
  if (status !== 'active' && status !== 'trialing') return { kind: 'free' };
  if (subscription.cancelAtPeriodEnd) {
    return { kind: 'cancelling', endsAt: subscription.currentPeriodEnd };
  }
  return status === 'trialing'
    ? { kind: 'trialing', interval, amountCents, trialEndsAt: subscription.trialEnd }
    : { kind: 'active', interval, amountCents, renewsAt: subscription.currentPeriodEnd };
}

/** A paid plan that still needs money: the shell's "payment failed" banner. */
export function needsPayment(me: Pick<BillingMe, 'source' | 'subscription' | 'complimentary'>) {
  return planStatusOf(me).kind === 'pastDue';
}

// Usage ---------------------------------------------------------------------------------------

export type UsageMeter =
  | { id: 'partnerRequests' | 'studyGroups'; kind: 'limited'; used: number; limit: number }
  | { id: 'partnerRequests'; kind: 'unlimited'; used: number }
  | { id: 'studyGroups'; kind: 'notIncluded' }
  /** Video calls aren't counted yet: the allowance only, never a used number. */
  | {
      id: 'videoMinutes';
      kind: 'notTracked';
      limit: number | null;
      fairUseHours: number | null;
    }
  | { id: 'videoMinutes'; kind: 'limited'; used: number; limit: number }
  | { id: 'videoMinutes'; kind: 'unlimited'; used: number };

/** The meters on Plan & billing, in order: partner requests, study groups, video minutes. */
export function usageMeters(usage: BillingUsage): UsageMeter[] {
  const { partnerRequests, studyGroups, videoMinutes } = usage;
  const requests: UsageMeter =
    partnerRequests.limit === null
      ? { id: 'partnerRequests', kind: 'unlimited', used: partnerRequests.used }
      : {
          id: 'partnerRequests',
          kind: 'limited',
          used: partnerRequests.used,
          limit: partnerRequests.limit,
        };
  const groups: UsageMeter =
    studyGroups.limit === 0
      ? { id: 'studyGroups', kind: 'notIncluded' }
      : { id: 'studyGroups', kind: 'limited', used: studyGroups.used, limit: studyGroups.limit };
  let video: UsageMeter;
  if (!videoMinutes.tracked) {
    video = {
      id: 'videoMinutes',
      kind: 'notTracked',
      limit: videoMinutes.limit,
      fairUseHours: videoMinutes.fairUseHours,
    };
  } else if (videoMinutes.limit === null) {
    video = { id: 'videoMinutes', kind: 'unlimited', used: videoMinutes.used };
  } else {
    video = {
      id: 'videoMinutes',
      kind: 'limited',
      used: videoMinutes.used,
      limit: videoMinutes.limit,
    };
  }
  return [requests, groups, video];
}

/** How full a meter is, 0 to 1 (a limit of 0 is full). */
export function shareUsed(used: number, limit: number): number {
  return limit <= 0 ? 1 : Math.min(1, used / limit);
}

// Prices ----------------------------------------------------------------------------------------

export function priceFor(plan: PlanView, interval: BillingInterval): PriceView | null {
  return interval === 'year' ? plan.prices.year : plan.prices.month;
}

/** The plan can be bought now (not Free, not coming soon, with a price). */
export function isForSale(plan: PlanView): boolean {
  return (
    plan.forSale &&
    !plan.isDefault &&
    plan.comingSoonLabel === null &&
    (plan.prices.month !== null || plan.prices.year !== null)
  );
}

/** The plan "Upgrade" leads to: the one with a badge ("Most popular"), else the first on sale. */
export function recommendedPlan(plans: readonly PlanView[]): PlanView | null {
  const onSale = plans.filter(isForSale);
  return onSale.find((plan) => plan.badge !== null) ?? onSale[0] ?? null;
}

/** The interval a plan is sold at when the chosen one has no price. */
export function intervalFor(plan: PlanView, wanted: BillingInterval): BillingInterval | null {
  if (priceFor(plan, wanted)) return wanted;
  const other: BillingInterval = wanted === 'year' ? 'month' : 'year';
  return priceFor(plan, other) ? other : null;
}

/** A yearly price spread over twelve months, in cents. */
export function perMonthOfYear(yearCents: number): number {
  return Math.round(yearCents / 12);
}

// Comparison table --------------------------------------------------------------------------

export type ComparisonCell =
  | { kind: 'count'; count: number }
  | { kind: 'unlimited' }
  | { kind: 'unlimitedFair'; hours: number | null }
  | { kind: 'yes' }
  | { kind: 'no' };

export const COMPARISON_ROWS = [
  'partnerRequests',
  'videoMinutes',
  'studyGroups',
  'groupMocks',
  'examiner',
  'priority',
] as const;
export type ComparisonRowId = (typeof COMPARISON_ROWS)[number];

function cellOf(row: ComparisonRowId, limits: PlanLimits): ComparisonCell {
  switch (row) {
    case 'partnerRequests':
      return limits.partnerRequestsPerWeek === null
        ? { kind: 'unlimited' }
        : { kind: 'count', count: limits.partnerRequestsPerWeek };
    case 'videoMinutes':
      return limits.videoMinutesPerMonth === null
        ? { kind: 'unlimitedFair', hours: limits.videoFairUseHours }
        : { kind: 'count', count: limits.videoMinutesPerMonth };
    case 'studyGroups':
      return limits.studyGroupsMax === 0
        ? { kind: 'no' }
        : { kind: 'count', count: limits.studyGroupsMax };
    case 'groupMocks':
      return limits.groupMockSize === null
        ? { kind: 'no' }
        : { kind: 'count', count: limits.groupMockSize };
    case 'examiner':
      return limits.examinerPractice ? { kind: 'yes' } : { kind: 'no' };
    case 'priority':
      return limits.prioritySupport ? { kind: 'yes' } : { kind: 'no' };
  }
}

/** One row per limit, one cell per plan (in the plans' order). */
export function comparisonRows(
  plans: readonly Pick<PlanView, 'limits'>[],
): { id: ComparisonRowId; cells: ComparisonCell[] }[] {
  return COMPARISON_ROWS.map((id) => ({ id, cells: plans.map((plan) => cellOf(id, plan.limits)) }));
}

// After checkout ---------------------------------------------------------------------------------

export type CheckoutResult = 'success' | 'pending' | 'expired';

/** Whether a finished checkout shows as paid yet (the webhook can land a moment later). */
export function checkoutResultOf(
  view: Pick<BillingMe, 'source' | 'subscription'> & Partial<Pick<BillingSync, 'checkoutStatus'>>,
): CheckoutResult {
  const status = view.subscription?.status;
  if (view.source === 'subscription' && (status === 'active' || status === 'trialing')) {
    return 'success';
  }
  return view.checkoutStatus === 'expired' ? 'expired' : 'pending';
}
