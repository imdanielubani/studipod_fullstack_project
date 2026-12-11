import { describe, expect, it } from 'vitest';

import {
  formatExamDays,
  formatExamMonth,
  formatOpenSessions,
  formatSignIn,
  formatStudyTimes,
  formatTimeZone,
  restrictionBanner,
} from './present';

describe('profile formatting', () => {
  it('formats time zones as city and offset', () => {
    expect(formatTimeZone('Africa/Lagos', new Date('2026-11-20T12:00:00Z'))).toBe('Lagos (GMT+1)');
    expect(formatTimeZone('Africa/Accra', new Date('2026-11-20T12:00:00Z'))).toBe('Accra (GMT)');
    expect(formatTimeZone(null)).toBe('Not given');
  });

  it('formats exam months and days', () => {
    expect(formatExamMonth('2027-01')).toBe('Jan 2027');
    expect(formatExamDays(['2026-05-09'])).toBe('9 May 2026');
    expect(formatExamDays(['2027-01-17', '2027-01-16'])).toBe('16–17 Jan 2027');
    expect(formatExamDays(['2027-01-16', '2027-01-20'])).toBe('16, 20 Jan 2027');
    expect(formatExamDays(['2027-01-30', '2027-02-02'])).toBe('30 Jan – 2 Feb 2027');
    expect(formatExamDays([])).toBe('None');
  });

  it('formats account facts', () => {
    expect(formatStudyTimes(['morning', 'evening'])).toBe('Mornings, Evenings');
    expect(formatSignIn(['password', 'google'])).toBe('Email and password, Google');
    expect(formatOpenSessions(0)).toBe('None');
    expect(formatOpenSessions(2)).toBe('2 devices');
  });

  it('writes the restriction banner', () => {
    expect(
      restrictionBanner({
        kind: 'blocked',
        at: '2026-11-08T10:00:00Z',
        reason: 'Scam or fraud',
        details: null,
        by: 'Tobi Okonkwo',
      }),
    ).toEqual({
      title: 'Blocked on 8 November by Tobi Okonkwo',
      description: 'Scam or fraud. They can’t sign in or make a new account with this email.',
    });
    expect(
      restrictionBanner({ kind: 'suspended', at: null, reason: null, details: null, by: null }),
    ).toEqual({ title: 'Suspended automatically', description: 'Until reactivated.' });
  });
});
