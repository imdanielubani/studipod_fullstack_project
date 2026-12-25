import { describe, expect, it } from 'vitest';

import type { AdminPlan } from '../api/contract';
import {
  changesPrice,
  EMPTY_PLAN_FORM,
  moveItem,
  newFeature,
  planToForm,
  toNewPlanInput,
  toPlanInput,
  validatePlanForm,
  yearlySaving,
  type PlanForm,
} from './plan-form';

const PLUS: AdminPlan = {
  id: 'plan_plus',
  key: 'plus',
  name: 'Plus',
  description: 'For serious revision.',
  badge: 'Most popular',
  comingSoonLabel: null,
  position: 1,
  isVisible: true,
  isDefault: false,
  forSale: true,
  prices: {
    month: { amountCents: 999, currency: 'usd' },
    year: { amountCents: 9900, currency: 'usd' },
  },
  yearlySavingCents: 2088,
  yearlySavingPercent: 17,
  limits: {
    partnerRequestsPerWeek: null,
    studyGroupsMax: 5,
    videoMinutesPerMonth: null,
    videoFairUseHours: 40,
    prioritySupport: true,
    groupMockSize: 6,
    examinerPractice: false,
  },
  features: ['Unlimited partner requests', 'Create up to 5 study groups'],
  stripe: { productId: 'prod_1', monthPriceId: 'price_m', yearPriceId: 'price_y', synced: true },
  activeSubscribers: 12,
  complimentaryUsers: 2,
  waitlistCount: 0,
  priceHistory: [],
  updatedAt: '2026-12-01T10:00:00.000Z',
};

const form = (change: Partial<PlanForm> = {}): PlanForm => ({ ...planToForm(PLUS), ...change });

describe('toPlanInput', () => {
  it('turns dollars into cents and Unlimited into null', () => {
    expect(toPlanInput(form(), { isDefault: false })).toEqual({
      name: 'Plus',
      description: 'For serious revision.',
      badge: 'Most popular',
      comingSoonLabel: null,
      isVisible: true,
      monthlyPriceCents: 999,
      yearlyPriceCents: 9900,
      features: ['Unlimited partner requests', 'Create up to 5 study groups'],
      limits: PLUS.limits,
    });
  });

  it('sends null for an empty price, numbers for limits and trims text', () => {
    const input = toPlanInput(
      form({
        name: '  Plus ',
        badge: '  ',
        monthlyPrice: '12.50',
        yearlyPrice: '',
        partnerRequestsUnlimited: false,
        partnerRequestsPerWeek: '25',
        videoUnlimited: false,
        videoMinutesPerMonth: '600',
        videoFairUseHours: '',
        groupMockIncluded: false,
        reason: ' New pricing ',
      }),
      { isDefault: false },
    );
    expect(input).toMatchObject({
      name: 'Plus',
      badge: null,
      monthlyPriceCents: 1250,
      yearlyPriceCents: null,
      reason: 'New pricing',
      limits: {
        partnerRequestsPerWeek: 25,
        videoMinutesPerMonth: 600,
        videoFairUseHours: null,
        groupMockSize: null,
      },
    });
  });

  it('never sends prices or coming soon for the Free plan', () => {
    const input = toPlanInput(
      form({ monthlyPrice: '5', yearlyPrice: '50', comingSoonLabel: 'Soon' }),
      { isDefault: true },
    );
    expect(input.monthlyPriceCents).toBeNull();
    expect(input.yearlyPriceCents).toBeNull();
    expect(input.comingSoonLabel).toBeNull();
  });

  it('adds the key for a new plan and leaves out an empty reason', () => {
    const input = toNewPlanInput({ ...EMPTY_PLAN_FORM, key: ' pro ', name: 'Pro' });
    expect(input.key).toBe('pro');
    expect('reason' in input).toBe(false);
  });
});

describe('validatePlanForm', () => {
  it('accepts a complete plan', () => {
    expect(validatePlanForm(form(), { isNew: false, isDefault: false })).toEqual({});
  });

  it('checks the key, name, prices, limits and each feature', () => {
    const feature = newFeature('');
    const errors = validatePlanForm(
      {
        ...form(),
        key: 'Bad Key',
        name: '',
        monthlyPrice: '0.10',
        yearlyPrice: 'ten',
        partnerRequestsUnlimited: false,
        partnerRequestsPerWeek: '10001',
        studyGroupsMax: '-1',
        groupMockIncluded: true,
        groupMockSize: '',
        features: [feature],
      },
      { isNew: true, isDefault: false },
    );
    expect(Object.keys(errors).sort()).toEqual(
      [
        'key',
        'name',
        'monthlyPrice',
        'yearlyPrice',
        'partnerRequestsPerWeek',
        'studyGroupsMax',
        'groupMockSize',
        `feature-${feature.id}`,
      ].sort(),
    );
  });

  it('ignores prices on the Free plan and allows at most 12 features', () => {
    const features = Array.from({ length: 13 }, (_, i) => newFeature(`Feature ${i}`));
    const errors = validatePlanForm(form({ monthlyPrice: 'nope', features }), {
      isNew: false,
      isDefault: true,
    });
    expect(errors.monthlyPrice).toBeUndefined();
    expect(errors.features).toBe('A plan can list up to 12 features.');
  });
});

describe('plan helpers', () => {
  it('knows when a save makes a new price', () => {
    expect(changesPrice(PLUS, form())).toBe(false);
    expect(changesPrice(PLUS, form({ monthlyPrice: '10.99' }))).toBe(true);
    expect(changesPrice(PLUS, form({ yearlyPrice: '' }))).toBe(true);
  });

  it('works out the yearly saving', () => {
    expect(yearlySaving(999, 9900)).toEqual({ cents: 2088, percent: 17 });
    expect(yearlySaving(999, 12000)).toBeNull();
    expect(yearlySaving(null, 9900)).toBeNull();
  });

  it('moves items without changing the original list', () => {
    const list = ['a', 'b', 'c'];
    expect(moveItem(list, 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(list, 0, -1)).toEqual(['a', 'b', 'c']);
    expect(list).toEqual(['a', 'b', 'c']);
  });
});
