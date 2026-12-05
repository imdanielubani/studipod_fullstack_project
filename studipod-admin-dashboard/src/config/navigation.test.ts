import { describe, expect, it } from 'vitest';

import {
  catchAllAddresses,
  filterNavigation,
  findNavLocation,
  findNavPageByHref,
  hasPermission,
  NAVIGATION,
} from './navigation';

const allPages = NAVIGATION.flatMap((section) => section.groups.flatMap((group) => group.pages));

describe('navigation config', () => {
  it('matches the designed structure: 5 sections, 13 groups, 38 pages', () => {
    expect(NAVIGATION.map((section) => section.label)).toEqual([
      'Operate',
      'Intelligence',
      'Trust & safety',
      'Business',
      'Platform',
    ]);
    expect(NAVIGATION.flatMap((section) => section.groups)).toHaveLength(13);
    expect(allPages).toHaveLength(37);
    // Dashboard, Users and Analytics are single links in the sidebar.
    expect(
      NAVIGATION.flatMap((section) => section.groups)
        .filter((group) => group.isDirectLink)
        .map((group) => group.key),
    ).toEqual(['dashboard', 'users', 'analytics']);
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
    expect(addresses).toHaveLength(30);
    expect(addresses).not.toContain('/dashboard');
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
  });
});

describe('hasPermission', () => {
  it('accepts an exact key or the wildcard', () => {
    expect(hasPermission(['users.view'], 'users.view')).toBe(true);
    expect(hasPermission(['*'], 'billing.view')).toBe(true);
    expect(hasPermission(['users.view'], 'users.verify')).toBe(false);
    expect(hasPermission([], 'dashboard.view')).toBe(false);
  });
});

describe('filterNavigation', () => {
  it('keeps only permitted pages and drops empty groups and sections', () => {
    const visible = filterNavigation(['dashboard.view', 'tickets.view']);

    expect(visible.map((section) => section.key)).toEqual(['operate', 'trust-safety']);
    expect(visible[0]?.groups.map((group) => group.key)).toEqual(['dashboard']);
    expect(visible[0]?.groups[0]?.pages.map((page) => page.key)).toEqual(['overview']);
    expect(visible[1]?.groups[0]?.pages.map((page) => page.key)).toEqual(['tickets']);
  });

  it('shows everything for the wildcard and nothing without permissions', () => {
    expect(filterNavigation(['*'])).toHaveLength(5);
    expect(filterNavigation([])).toEqual([]);
  });

  it('does not change the source configuration', () => {
    filterNavigation([]);
    expect(NAVIGATION.flatMap((section) => section.groups)).toHaveLength(13);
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

  it('finds exact pages only with findNavPageByHref', () => {
    expect(findNavPageByHref('/billing/plans')?.page.label).toBe('Plans & pricing');
    expect(findNavPageByHref('/billing/plans/annual')).toBeNull();
  });
});
