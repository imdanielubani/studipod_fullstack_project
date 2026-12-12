import { describe, expect, it } from 'vitest';

import { adminName, blockedSomeone, reportedByLabel } from './format';

describe('adminName', () => {
  it('names the administrator, or says their account was deleted', () => {
    expect(adminName({ id: 'adm_1', fullName: 'Daniel Ubani' })).toBe('Daniel Ubani');
    expect(adminName(null)).toBe('Deleted administrator');
  });
});

describe('reportedByLabel', () => {
  it('never names candidates and mentions an administrator report', () => {
    expect(reportedByLabel({ reportersCount: 2, reports: [{ source: 'messages' }] })).toBe(
      '2 people, not shown',
    );
    expect(reportedByLabel({ reportersCount: 0, reports: [{ source: 'admin' }] })).toBe(
      'An administrator',
    );
    expect(
      reportedByLabel({
        reportersCount: 1,
        reports: [{ source: 'partners' }, { source: 'admin' }],
      }),
    ).toBe('1 person, not shown, and an administrator');
  });
});

describe('blockedSomeone', () => {
  it('describes whether they blocked someone who reported them', () => {
    expect(blockedSomeone(true)).toBe('blocked someone who reported them');
    expect(blockedSomeone(false)).toBe('hasn’t blocked anyone who reported them');
  });
});
