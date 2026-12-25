import {
  BILLING_LIMITS as LIMITS,
  type AdminPlan,
  type NewPlanInput,
  type PlanInput,
  type PlanLimits,
} from '../api/contract';
import { centsToDollarsText, dollarsToCents } from './money';

/**
 * The plan editor's form. Prices are typed in dollars and limits as text so a field can be
 * cleared while typing; toPlanInput turns it into what the API takes (cents, numbers, nulls).
 */
export type PlanForm = {
  key: string;
  name: string;
  description: string;
  badge: string;
  comingSoonLabel: string;
  isVisible: boolean;
  monthlyPrice: string;
  yearlyPrice: string;
  features: ReadonlyArray<{ id: string; text: string }>;
  partnerRequestsUnlimited: boolean;
  partnerRequestsPerWeek: string;
  studyGroupsMax: string;
  videoUnlimited: boolean;
  videoMinutesPerMonth: string;
  videoFairUseHours: string;
  prioritySupport: boolean;
  groupMockIncluded: boolean;
  groupMockSize: string;
  examinerPractice: boolean;
  reason: string;
};

export type PlanFormErrors = Partial<Record<keyof PlanForm | `feature-${string}`, string>>;

let nextFeatureId = 0;
export const newFeature = (text = '') => ({ id: `feature-${(nextFeatureId += 1)}`, text });

export const EMPTY_PLAN_FORM: PlanForm = {
  key: '',
  name: '',
  description: '',
  badge: '',
  comingSoonLabel: '',
  isVisible: false,
  monthlyPrice: '',
  yearlyPrice: '',
  features: [],
  partnerRequestsUnlimited: false,
  partnerRequestsPerWeek: '10',
  studyGroupsMax: '0',
  videoUnlimited: false,
  videoMinutesPerMonth: '0',
  videoFairUseHours: '',
  prioritySupport: false,
  groupMockIncluded: false,
  groupMockSize: '',
  examinerPractice: false,
  reason: '',
};

const numberText = (value: number | null) => (value === null ? '' : String(value));

/** The form for an existing plan. */
export function planToForm(plan: AdminPlan): PlanForm {
  const { limits } = plan;
  return {
    key: plan.key,
    name: plan.name,
    description: plan.description,
    badge: plan.badge ?? '',
    comingSoonLabel: plan.comingSoonLabel ?? '',
    isVisible: plan.isVisible,
    monthlyPrice: centsToDollarsText(plan.prices.month?.amountCents ?? null),
    yearlyPrice: centsToDollarsText(plan.prices.year?.amountCents ?? null),
    features: plan.features.map((text) => newFeature(text)),
    partnerRequestsUnlimited: limits.partnerRequestsPerWeek === null,
    partnerRequestsPerWeek: numberText(limits.partnerRequestsPerWeek) || '10',
    studyGroupsMax: String(limits.studyGroupsMax),
    videoUnlimited: limits.videoMinutesPerMonth === null,
    videoMinutesPerMonth: numberText(limits.videoMinutesPerMonth) || '0',
    videoFairUseHours: numberText(limits.videoFairUseHours),
    prioritySupport: limits.prioritySupport,
    groupMockIncluded: limits.groupMockSize !== null,
    groupMockSize: numberText(limits.groupMockSize),
    examinerPractice: limits.examinerPractice,
    reason: '',
  };
}

const INT_PATTERN = /^\d+$/;
/** A whole number from 0 to 10,000, or null when the text isn't one. */
function toLimit(text: string): number | null {
  const trimmed = text.trim();
  if (!INT_PATTERN.test(trimmed)) return null;
  const value = Number(trimmed);
  return value <= LIMITS.limitMax ? value : null;
}

const LIMIT_ERROR = `Enter a whole number from 0 to ${LIMITS.limitMax.toLocaleString('en-GB')}.`;
const PRICE_ERROR = 'Enter a price from $0.50 to $9,999.99, or leave it empty for no price.';

function priceProblem(text: string): string | null {
  if (!text.trim()) return null;
  const cents = dollarsToCents(text);
  if (cents === null || cents < LIMITS.priceMinCents || cents > LIMITS.priceMaxCents) {
    return PRICE_ERROR;
  }
  return null;
}

function textProblems(form: PlanForm, isNew: boolean): PlanFormErrors {
  const errors: PlanFormErrors = {};
  if (isNew && !LIMITS.keyPattern.test(form.key.trim())) {
    errors.key =
      'Use 2 to 40 lowercase letters, numbers and hyphens, starting with a letter (for example plus).';
  }
  if (!form.name.trim()) errors.name = 'Enter a name.';
  if (form.name.trim().length > LIMITS.nameMax)
    errors.name = `Use up to ${LIMITS.nameMax} characters.`;
  if (form.description.trim().length > LIMITS.descriptionMax) {
    errors.description = `Use up to ${LIMITS.descriptionMax} characters.`;
  }
  if (form.badge.trim().length > LIMITS.badgeMax)
    errors.badge = `Use up to ${LIMITS.badgeMax} characters.`;
  if (form.comingSoonLabel.trim().length > LIMITS.comingSoonMax) {
    errors.comingSoonLabel = `Use up to ${LIMITS.comingSoonMax} characters.`;
  }
  if (form.features.length > LIMITS.featuresMax) {
    errors.features = `A plan can list up to ${LIMITS.featuresMax} features.`;
  }
  for (const feature of form.features) {
    const length = feature.text.trim().length;
    if (length === 0) errors[`feature-${feature.id}`] = 'Write the feature, or remove this line.';
    if (length > LIMITS.featureMax) {
      errors[`feature-${feature.id}`] = `Use up to ${LIMITS.featureMax} characters.`;
    }
  }
  return errors;
}

function limitProblems(form: PlanForm): PlanFormErrors {
  const errors: PlanFormErrors = {};
  if (!form.partnerRequestsUnlimited && toLimit(form.partnerRequestsPerWeek) === null) {
    errors.partnerRequestsPerWeek = LIMIT_ERROR;
  }
  if (toLimit(form.studyGroupsMax) === null) errors.studyGroupsMax = LIMIT_ERROR;
  if (!form.videoUnlimited && toLimit(form.videoMinutesPerMonth) === null) {
    errors.videoMinutesPerMonth = LIMIT_ERROR;
  }
  if (form.videoFairUseHours.trim() && toLimit(form.videoFairUseHours) === null) {
    errors.videoFairUseHours = `${LIMIT_ERROR} Leave it empty for no fair use limit.`;
  }
  if (form.groupMockIncluded && toLimit(form.groupMockSize) === null) {
    errors.groupMockSize = LIMIT_ERROR;
  }
  return errors;
}

/** Every problem in the form; empty when it can be saved. */
export function validatePlanForm(
  form: PlanForm,
  { isNew, isDefault }: { isNew: boolean; isDefault: boolean },
): PlanFormErrors {
  const errors: PlanFormErrors = { ...textProblems(form, isNew), ...limitProblems(form) };
  if (!isDefault) {
    const monthly = priceProblem(form.monthlyPrice);
    const yearly = priceProblem(form.yearlyPrice);
    if (monthly) errors.monthlyPrice = monthly;
    if (yearly) errors.yearlyPrice = yearly;
  }
  return errors;
}

const orNull = (text: string) => text.trim() || null;
const priceCents = (text: string) => (text.trim() ? dollarsToCents(text) : null);

export function formToLimits(form: PlanForm): PlanLimits {
  return {
    partnerRequestsPerWeek: form.partnerRequestsUnlimited
      ? null
      : (toLimit(form.partnerRequestsPerWeek) ?? 0),
    studyGroupsMax: toLimit(form.studyGroupsMax) ?? 0,
    videoMinutesPerMonth: form.videoUnlimited ? null : (toLimit(form.videoMinutesPerMonth) ?? 0),
    videoFairUseHours: form.videoFairUseHours.trim() ? toLimit(form.videoFairUseHours) : null,
    prioritySupport: form.prioritySupport,
    groupMockSize: form.groupMockIncluded ? toLimit(form.groupMockSize) : null,
    examinerPractice: form.examinerPractice,
  };
}

/**
 * What the API takes: dollars become cents, an empty price means no price, Unlimited means
 * null. The Free plan never sends prices or a coming soon label. Call after validatePlanForm.
 */
export function toPlanInput(form: PlanForm, { isDefault }: { isDefault: boolean }): PlanInput {
  const reason = form.reason.trim();
  return {
    name: form.name.trim(),
    description: form.description.trim(),
    badge: orNull(form.badge),
    comingSoonLabel: isDefault ? null : orNull(form.comingSoonLabel),
    isVisible: form.isVisible,
    monthlyPriceCents: isDefault ? null : priceCents(form.monthlyPrice),
    yearlyPriceCents: isDefault ? null : priceCents(form.yearlyPrice),
    features: form.features.map((feature) => feature.text.trim()),
    limits: formToLimits(form),
    ...(reason ? { reason } : {}),
  };
}

export function toNewPlanInput(form: PlanForm): NewPlanInput {
  return { ...toPlanInput(form, { isDefault: false }), key: form.key.trim() };
}

/** True when saving would change a live price (a new Stripe price is made). */
export function changesPrice(plan: AdminPlan, form: PlanForm): boolean {
  if (plan.isDefault) return false;
  const month = plan.prices.month?.amountCents ?? null;
  const year = plan.prices.year?.amountCents ?? null;
  return priceCents(form.monthlyPrice) !== month || priceCents(form.yearlyPrice) !== year;
}

/** Saving per year against twelve monthly payments, when both prices are set and it's cheaper. */
export function yearlySaving(
  monthlyCents: number | null,
  yearlyCents: number | null,
): { cents: number; percent: number } | null {
  if (monthlyCents === null || yearlyCents === null) return null;
  const full = monthlyCents * 12;
  const cents = full - yearlyCents;
  if (cents <= 0) return null;
  return { cents, percent: Math.round((cents / full) * 100) };
}

/** Moves an item one place up (-1) or down (+1); returns a new list. */
export function moveItem<T>(items: ReadonlyArray<T>, index: number, step: -1 | 1): T[] {
  const target = index + step;
  if (target < 0 || target >= items.length) return [...items];
  const next = [...items];
  const [item] = next.splice(index, 1);
  if (item !== undefined) next.splice(target, 0, item);
  return next;
}
