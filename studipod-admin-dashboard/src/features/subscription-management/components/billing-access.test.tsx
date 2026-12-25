import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../api';
import type { AdminPlan, BillingApi } from '../api/contract';
import { billingPermissions } from '../lib/permissions';
import { EntitlementsPage } from './entitlements/entitlements-page';
import { BillingOverviewPage } from './overview/billing-overview-page';
import { PlanEditorPage } from './plans/plan-editor-page';
import { PlansPage } from './plans/plans-page';
import { BillingSettingsPage } from './settings/billing-settings-page';
import { SubscriptionsPage } from './subscriptions/subscriptions-page';
import { TransactionsPage } from './transactions/transactions-page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/billing',
  useSearchParams: () => new URLSearchParams(),
}));

let api: Partial<BillingApi>;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadBillingApi: () => Promise.resolve(api),
}));

const PLUS: AdminPlan = {
  id: 'plan_plus',
  key: 'plus',
  name: 'Plus',
  description: 'For serious revision.',
  badge: null,
  comingSoonLabel: null,
  position: 1,
  isVisible: true,
  isDefault: false,
  forSale: true,
  prices: { month: { amountCents: 999, currency: 'usd' }, year: null },
  yearlySavingCents: null,
  yearlySavingPercent: null,
  limits: {
    partnerRequestsPerWeek: null,
    studyGroupsMax: 5,
    videoMinutesPerMonth: null,
    videoFairUseHours: null,
    prioritySupport: false,
    groupMockSize: null,
    examinerPractice: false,
  },
  features: ['Unlimited partner requests'],
  stripe: { productId: null, monthPriceId: null, yearPriceId: null, synced: false },
  activeSubscribers: 0,
  complimentaryUsers: 0,
  waitlistCount: 0,
  priceHistory: [],
  updatedAt: '2026-12-01T10:00:00.000Z',
};

beforeEach(() => {
  api = { getPlan: vi.fn().mockResolvedValue(PLUS) };
});

describe('billingPermissions', () => {
  it('needs billing.view before anything else counts', () => {
    expect(billingPermissions([])).toEqual({
      canView: false,
      canManage: false,
      canManagePlans: false,
    });
    expect(billingPermissions(['billing.manage', 'plans.manage'])).toEqual({
      canView: false,
      canManage: false,
      canManagePlans: false,
    });
    expect(billingPermissions(['billing.view'])).toEqual({
      canView: true,
      canManage: false,
      canManagePlans: false,
    });
    expect(billingPermissions(['billing.view', 'billing.manage'])).toMatchObject({
      canManage: true,
      canManagePlans: false,
    });
    expect(billingPermissions(['*'])).toEqual({
      canView: true,
      canManage: true,
      canManagePlans: true,
    });
  });
});

describe('Billing pages without billing.view', () => {
  it.each([
    ['Overview', <BillingOverviewPage key="o" />],
    ['Plans', <PlansPage key="p" />],
    ['Subscriptions', <SubscriptionsPage key="s" />],
    ['Transactions', <TransactionsPage key="t" />],
    ['Entitlements', <EntitlementsPage key="e" />],
    ['Settings', <BillingSettingsPage key="b" />],
  ])('%s says the page needs billing.view and loads nothing', (_name, page) => {
    signInWith(['users.view']);
    renderWithQueries(page);
    expect(screen.getByText('You don’t have access to this page')).toBeTruthy();
    expect(screen.getByText(/billing\.view permission/)).toBeTruthy();
    expect(api.getPlan).not.toHaveBeenCalled();
  });
});

describe('Plan editor permissions', () => {
  it('is read-only without plans.manage', async () => {
    signInWith(['billing.view']);
    renderWithQueries(<PlanEditorPage id="plan_plus" />);
    expect(await screen.findByText('You can view this plan')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Save/ })).toBeNull();
    expect((screen.getByRole('textbox', { name: /^Name/ }) as HTMLInputElement).disabled).toBe(
      true,
    );
  });

  it('can be saved with plans.manage', async () => {
    signInWith(['billing.view', 'plans.manage']);
    renderWithQueries(<PlanEditorPage id="plan_plus" />);
    expect((await screen.findAllByRole('button', { name: /Save/ })).length).toBeGreaterThan(0);
    expect(screen.queryByText('You can view this plan')).toBeNull();
  });

  it('says who can create plans', () => {
    signInWith(['billing.view']);
    renderWithQueries(<PlanEditorPage />);
    expect(screen.getByText('You can’t create plans')).toBeTruthy();
  });
});
