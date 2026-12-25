import { describe, expect, it } from 'vitest';

import {
  catchAllAddresses,
  filterNavigation,
  findNavLocation,
  findNavPageByHref,
  EVERY_ADMINISTRATOR,
  hasPermission,
  NAVIGATION,
} from './navigation';

const allPages = NAVIGATION.flatMap((section) => section.groups.flatMap((group) => group.pages));

describe('navigation config', () => {
  it('matches the designed structure: 5 sections, 16 groups, 50 pages', () => {
    expect(NAVIGATION.map((section) => section.label)).toEqual([
      'Operate',
      'Intelligence',
      'Trust & safety',
      'Business',
      'Platform',
    ]);
    expect(NAVIGATION.flatMap((section) => section.groups)).toHaveLength(16);
    expect(allPages).toHaveLength(50);
    // Dashboard, Users, Study groups and Analytics are single links in the sidebar.
    expect(
      NAVIGATION.flatMap((section) => section.groups)
        .filter((group) => group.isDirectLink)
        .map((group) => group.key),
    ).toEqual(['dashboard', 'users', 'groups', 'analytics']);
  });

  it('gives every page a unique key and address', () => {
    expect(new Set(allPages.map((page) => page.key)).size).toBe(allPages.length);
    expect(new Set(allPages.map((page) => page.href)).size).toBe(allPages.length);
    allPages.forEach((page) => expect(page.href).toMatch(/^\/[a-z0-9/-]+$/));
  });
});

describe('catchAllAddresses', () => {
  it('lists every navigation page without a dedicated screen', () => {
    const addresses = catchAllAddresses();
    expect(addresses).toHaveLength(5);
    expect(addresses).not.toContain('/dashboard');
    // The Resource library and Reported resources have their own screens.
    expect(addresses).not.toContain('/resources');
    expect(addresses).not.toContain('/resources/review');
    // The catalogue screens, Import & export included, have their own pages.
    expect(addresses).not.toContain('/examinations');
    expect(addresses).not.toContain('/examinations/professions');
    expect(addresses).not.toContain('/examinations/requests');
    expect(addresses).not.toContain('/subjects');
    expect(addresses).not.toContain('/examinations/import-export');
    // All users has its own page; the verification queue was retired.
    expect(addresses).not.toContain('/users');
    expect(addresses).not.toContain('/users/verification');
    // My profile and Security have their own screens.
    expect(addresses).not.toContain('/profile');
    expect(addresses).not.toContain('/profile/security');
    // Matching Configuration and Activity have their own screens.
    expect(addresses).not.toContain('/matching');
    expect(addresses).not.toContain('/matching/activity');
    // Bookings Sessions, Problems and Booking settings have their own screens.
    expect(addresses).not.toContain('/bookings');
    expect(addresses).not.toContain('/bookings/problems');
    expect(addresses).not.toContain('/scheduling');
    // Moderation Queue, Blocks and History have their own screens.
    expect(addresses).not.toContain('/moderation');
    expect(addresses).not.toContain('/moderation/blocks');
    expect(addresses).not.toContain('/moderation/history');
    // Every Feed page has its own screen.
    expect(addresses.filter((address) => address.startsWith('/feed'))).toEqual([]);
    // Notifications Templates, Delivery log, Reminder rules and Announcements have their own screens.
    expect(addresses).not.toContain('/notifications');
    expect(addresses).not.toContain('/notifications/delivery-log');
    expect(addresses).not.toContain('/notifications/reminders');
    expect(addresses).not.toContain('/notifications/announcements');
    // Study groups has its own screen.
    expect(addresses).not.toContain('/groups');
    // The audit log has its own screen.
    expect(addresses).not.toContain('/audit-logs');
    // Every Billing page has its own screen.
    expect(addresses.filter((address) => address.startsWith('/billing'))).toEqual([]);
  });
});

describe('hasPermission', () => {
  it('accepts an exact key or the wildcard', () => {
    expect(hasPermission(['users.view'], 'users.view')).toBe(true);
    expect(hasPermission(['*'], 'billing.view')).toBe(true);
    expect(hasPermission(['users.view'], 'users.verify')).toBe(false);
    expect(hasPermission([], 'dashboard.view')).toBe(false);
    expect(hasPermission([], EVERY_ADMINISTRATOR)).toBe(true);
  });
});

describe('filterNavigation', () => {
  it('keeps only permitted pages and drops empty groups and sections', () => {
    const visible = filterNavigation(['dashboard.view', 'tickets.view']);

    expect(visible.map((section) => section.key)).toEqual(['operate', 'trust-safety', 'platform']);
    expect(visible[0]?.groups.map((group) => group.key)).toEqual(['dashboard']);
    expect(visible[0]?.groups[0]?.pages.map((page) => page.key)).toEqual(['overview']);
    expect(visible[1]?.groups[0]?.pages.map((page) => page.key)).toEqual(['tickets']);
  });

  it('shows everything for the wildcard and nothing without permissions', () => {
    expect(filterNavigation(['*'])).toHaveLength(5);
    // Without permissions only Settings › Account (My profile) is left.
    const bare = filterNavigation([]);
    expect(bare.map((section) => section.key)).toEqual(['platform']);
    expect(bare[0]?.groups.flatMap((group) => group.pages.map((page) => page.key))).toEqual([
      'account',
    ]);
  });

  it('does not change the source configuration', () => {
    filterNavigation([]);
    expect(NAVIGATION.flatMap((section) => section.groups)).toHaveLength(16);
  });
});

describe('findNavLocation', () => {
  it('prefers the longest matching page', () => {
    expect(findNavLocation('/examinations/professions')?.page.key).toBe('professions-levels');
    expect(findNavLocation('/examinations')?.page.key).toBe('exam-catalogue');
  });

  it('keeps a record page inside its list page', () => {
    const location = findNavLocation('/users/0193-abc');
    expect(location?.group.key).toBe('users');
    expect(location?.page.key).toBe('all-users');
  });

  it('does not treat a shared prefix as a match', () => {
    expect(findNavLocation('/usersettings')).toBeNull();
  });

  it('orders the Examinations pages as designed', () => {
    const examinations = NAVIGATION.flatMap((section) => section.groups).find(
      (group) => group.key === 'examinations',
    );
    expect(examinations?.pages.map((page) => page.label)).toEqual([
      'Exam catalogue',
      'Professions & levels',
      'Requests',
      'Taxonomy',
      'Import & export',
    ]);
    expect(findNavLocation('/examinations/requests')?.page.key).toBe('catalogue-requests');
  });

  it('puts My profile under Settings › Account and email screens under Email templates', () => {
    expect(findNavLocation('/profile')?.page.key).toBe('account');
    expect(findNavLocation('/profile/security')?.page.key).toBe('account');
    expect(findNavLocation('/settings/email-templates/staff.sign-in-code')?.page.key).toBe(
      'email-templates',
    );
    expect(findNavLocation('/settings/email-templates/branding/candidate')?.group.key).toBe(
      'settings',
    );
  });

  it('keeps every Billing page under /billing, open with billing.view', () => {
    const billing = NAVIGATION.flatMap((section) => section.groups).find(
      (group) => group.key === 'billing',
    );
    expect(billing?.pages.map((page) => [page.label, page.href, page.permission])).toEqual([
      ['Overview', '/billing', 'billing.view'],
      ['Plans & pricing', '/billing/plans', 'billing.view'],
      ['Subscriptions', '/billing/subscriptions', 'billing.view'],
      ['Transactions', '/billing/transactions', 'billing.view'],
      ['Entitlements', '/billing/entitlements', 'billing.view'],
      ['Billing settings', '/billing/settings', 'billing.view'],
    ]);
    expect(billing?.pages.every((page) => page.hasDedicatedPage)).toBe(true);
    expect(findNavLocation('/billing/subscriptions/sub_1')?.page.key).toBe('subscriptions');
    expect(findNavLocation('/billing/transactions/pay_1')?.page.key).toBe('transactions');
    expect(findNavLocation('/billing/plans/new')?.page.key).toBe('plans-pricing');
    expect(filterNavigation(['billing.view']).map((section) => section.key)).toContain('business');
  });

  it('finds exact pages only with findNavPageByHref', () => {
    expect(findNavPageByHref('/billing/plans')?.page.label).toBe('Plans & pricing');
    expect(findNavPageByHref('/billing/plans/annual')).toBeNull();
  });
});
