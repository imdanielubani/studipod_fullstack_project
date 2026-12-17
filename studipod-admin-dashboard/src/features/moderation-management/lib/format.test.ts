import { describe, expect, it } from 'vitest';

import {
  adminName,
  blockDetail,
  blockTitle,
  blockedByLabel,
  blockedSomeone,
  caseReasonLine,
  caseTitle,
  reasonLabel,
  reportedByLabel,
  timelineTitle,
} from './format';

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

describe('block alerts', () => {
  const at = '2025-03-04T09:15:00.000Z';

  it('labels a case only blocks brought in', () => {
    expect(reasonLabel('blocked')).toBe('Blocked by a candidate');
    expect(caseReasonLine({ reason: 'blocked', blocksCount: 3 })).toBe('Blocked by 3 people');
    expect(caseReasonLine({ reason: 'blocked', blocksCount: 1 })).toBe('Blocked by 1 person');
    expect(caseTitle({ reason: 'blocked', where: 'profile', blocksCount: 2 })).toBe(
      'Blocked by 2 people',
    );
  });

  it('adds blocks to a report’s line', () => {
    expect(caseReasonLine({ reason: 'harassment', blocksCount: 0 })).toBe('Harassment');
    expect(caseReasonLine({ reason: 'spam', blocksCount: 2 })).toBe('Spam · 2 blocks');
  });

  it('says where and when a block happened, never who', () => {
    expect(blockTitle({ source: 'messages' })).toBe('Blocked from Messages');
    expect(blockTitle({ source: 'profile' })).toBe('Blocked from their profile');
    expect(
      blockDetail({
        context: 'messageRequest',
        group: null,
        withReport: false,
        createdAt: at,
        unblockedAt: null,
      }),
    ).toMatch(/^When deleting a message request · 4 Mar 2025, \d{1,2}:\d\d [AP]M$/);
  });

  it('notes reports sent with it, the group, and unblocking', () => {
    const text = blockDetail({
      context: 'groupChat',
      group: { id: 'g1', name: 'Final FRCA, Sep 2027' },
      withReport: true,
      createdAt: at,
      unblockedAt: at,
    });
    expect(text).toMatch(
      /^In study group Final FRCA, Sep 2027 · sent with a report · 4 Mar 2025, \d{1,2}:\d\d [AP]M · unblocked 4 Mar 2025, \d{1,2}:\d\d [AP]M$/,
    );
    expect(
      blockDetail({
        context: null,
        group: null,
        withReport: false,
        createdAt: at,
        unblockedAt: null,
      }),
    ).toMatch(/^4 Mar 2025, \d{1,2}:\d\d [AP]M$/);
  });

  it('counts who blocked without naming them', () => {
    expect(blockedByLabel(0)).toBe('No one');
    expect(blockedByLabel(1)).toBe('1 person, not shown');
    expect(blockedByLabel(3)).toBe('3 people, not shown');
  });

  it('titles the block timeline entries', () => {
    const candidate = { type: 'candidate' as const, id: null, fullName: null };
    const system = { type: 'system' as const, id: null, fullName: null };
    expect(timelineTitle({ kind: 'blockAdded', at, actor: candidate, note: null })).toBe(
      'A candidate blocked them',
    );
    expect(timelineTitle({ kind: 'repeatedBlocks', at, actor: system, note: null })).toBe(
      'Raised to high for repeated blocks',
    );
  });
});
