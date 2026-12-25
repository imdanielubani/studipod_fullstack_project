import type {
  BillingPlan,
  BillingPlanFeature,
  BillingPlanPrice,
  Prisma,
} from '../../database/prisma/generated/client';
import { BILLING_CURRENCY, type BillingIntervalValue } from './billing.constants';

// Plans as candidates and administrators see them. Prices are in US cents.

export const PLAN_INCLUDE = {
  features: { orderBy: { position: 'asc' } },
  prices: { where: { archivedAt: null }, orderBy: { createdAt: 'desc' } },
} as const satisfies Prisma.BillingPlanInclude;

export type PlanRow = BillingPlan & {
  readonly features: readonly BillingPlanFeature[];
  readonly prices: readonly BillingPlanPrice[];
};

export interface PlanLimits {
  /** Null: unlimited. */
  readonly partnerRequestsPerWeek: number | null;
  /** 0: can't create a study group. */
  readonly studyGroupsMax: number;
  /** Null: unlimited (fair use). */
  readonly videoMinutesPerMonth: number | null;
  readonly videoFairUseHours: number | null;
  readonly prioritySupport: boolean;
  /** Null: not included. */
  readonly groupMockSize: number | null;
  readonly examinerPractice: boolean;
}

export interface PriceView {
  readonly amountCents: number;
  readonly currency: typeof BILLING_CURRENCY;
}

export interface PlanView {
  readonly id: string;
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly badge: string | null;
  readonly comingSoonLabel: string | null;
  readonly position: number;
  readonly isVisible: boolean;
  readonly isDefault: boolean;
  /** Can be bought now: not the default plan, not "coming soon", with a price. */
  readonly forSale: boolean;
  readonly prices: { readonly month: PriceView | null; readonly year: PriceView | null };
  /** A year paid monthly minus the yearly price, when both exist and it is cheaper. */
  readonly yearlySavingCents: number | null;
  readonly yearlySavingPercent: number | null;
  readonly limits: PlanLimits;
  readonly features: readonly string[];
}

export function limitsOf(plan: BillingPlan): PlanLimits {
  return {
    partnerRequestsPerWeek: plan.partnerRequestsPerWeek,
    studyGroupsMax: plan.studyGroupsMax,
    videoMinutesPerMonth: plan.videoMinutesPerMonth,
    videoFairUseHours: plan.videoFairUseHours,
    prioritySupport: plan.prioritySupport,
    groupMockSize: plan.groupMockSize,
    examinerPractice: plan.examinerPractice,
  };
}

/** The price in force for an interval (the newest one that isn't archived). */
export function currentPrice(
  plan: Pick<PlanRow, 'prices'>,
  interval: BillingIntervalValue,
): BillingPlanPrice | null {
  const wanted = interval === 'month' ? 'MONTH' : 'YEAR';
  return plan.prices.find((price) => price.interval === wanted && !price.archivedAt) ?? null;
}

const priceView = (price: BillingPlanPrice | null): PriceView | null =>
  price ? { amountCents: price.amountCents, currency: BILLING_CURRENCY } : null;

export function isForSale(plan: PlanRow): boolean {
  return (
    !plan.isDefault &&
    !plan.comingSoonLabel &&
    (currentPrice(plan, 'month') !== null || currentPrice(plan, 'year') !== null)
  );
}

export function yearlySaving(
  monthCents: number | null,
  yearCents: number | null,
): { cents: number; percent: number } | null {
  if (monthCents === null || yearCents === null || monthCents <= 0) return null;
  const cents = monthCents * 12 - yearCents;
  if (cents <= 0) return null;
  return { cents, percent: Math.round((cents / (monthCents * 12)) * 100) };
}

export function planView(plan: PlanRow): PlanView {
  const month = currentPrice(plan, 'month');
  const year = currentPrice(plan, 'year');
  const saving = yearlySaving(month?.amountCents ?? null, year?.amountCents ?? null);
  return {
    id: plan.id,
    key: plan.key,
    name: plan.name,
    description: plan.description,
    badge: plan.badge,
    comingSoonLabel: plan.comingSoonLabel,
    position: plan.position,
    isVisible: plan.isVisible,
    isDefault: plan.isDefault,
    forSale: isForSale(plan),
    prices: { month: priceView(month), year: priceView(year) },
    yearlySavingCents: saving?.cents ?? null,
    yearlySavingPercent: saving?.percent ?? null,
    limits: limitsOf(plan),
    features: plan.features.map((feature) => feature.text),
  };
}

export const INTERVAL_TO_DB = { month: 'MONTH', year: 'YEAR' } as const;
export const INTERVAL_FROM_DB = { MONTH: 'month', YEAR: 'year' } as const;
