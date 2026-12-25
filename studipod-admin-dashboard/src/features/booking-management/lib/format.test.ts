import { describe, expect, it } from 'vitest';

import { ApiError } from '@/services/http/api-error';

import { DEFAULT_SETTINGS } from '@tests/fixtures/booking-management/mock-bookings-api';
import {
  averageRatingLine,
  formatMinutes,
  formatSlot,
  normaliseSettings,
  sameSettings,
  serverErrors,
  ratingLabel,
  sessionBadge,
  settingsErrors,
} from './format';

describe('booking formatting', () => {
  it('labels sessions by what is happening to them', () => {
    expect(
      sessionBadge({ status: 'confirmed', phase: 'inProgress', pendingTime: null }).label,
    ).toBe('In progress');
    expect(
      sessionBadge({
        status: 'confirmed',
        phase: 'upcoming',
        pendingTime: {
          startsAt: '2026-12-14T19:00:00Z',
          endsAt: '2026-12-14T20:00:00Z',
          proposedBy: { id: 'u', fullName: 'Fatima Bello', email: 'f@x.com', avatarUrl: null },
        },
      }).label,
    ).toBe('New time proposed');
    expect(sessionBadge({ status: 'proposed', phase: 'upcoming', pendingTime: null }).label).toBe(
      'Waiting for an answer',
    );
    expect(sessionBadge({ status: 'noShow', phase: 'past', pendingTime: null }).label).toBe(
      'No-show',
    );
  });

  it('formats times in UTC and lengths in words', () => {
    expect(formatSlot('2026-11-26T19:00:00Z', '2026-11-26T20:00:00Z')).toEqual({
      day: 'Thu, 26 Nov 2026',
      time: '7:00 PM to 8:00 PM',
    });
    expect(formatMinutes(90)).toBe('1 hour 30 min');
  });
});

describe('settings validation', () => {
  it('accepts the defaults', () => {
    expect(settingsErrors(DEFAULT_SETTINGS)).toEqual({});
  });

  it('flags every field that is out of range, by path', () => {
    const errors = settingsErrors({
      ...DEFAULT_SETTINGS,
      requestExpiryDays: 31,
      maxPeople: { ...DEFAULT_SETTINGS.maxPeople, group: 1 },
      reliability: { ...DEFAULT_SETTINGS.reliability, windowDays: 6 },
      customLength: { enabled: true, min: 60, max: 60 },
      visibility: { ...DEFAULT_SETTINGS.visibility, private: false },
      sessionLengths: [30, 30],
    });
    expect(Object.keys(errors).sort()).toEqual([
      'customLength.max',
      'maxPeople.group',
      'reliability.windowDays',
      'requestExpiryDays',
      'sessionLengths',
      'visibility.private',
    ]);
    expect(errors.sessionLengths).toBe('Each length can only be offered once.');
    expect(errors['customLength.max']).toBe('The longest must be more than the shortest.');
  });

  it('limits how many lengths are offered', () => {
    expect(settingsErrors({ ...DEFAULT_SETTINGS, sessionLengths: [] }).sessionLengths).toBe(
      'Offer from 1 to 6 lengths.',
    );
    expect(settingsErrors({ ...DEFAULT_SETTINGS, sessionLengths: [4] }).sessionLengths).toMatch(
      /from 5 to 180/,
    );
  });

  it('maps server field issues onto the same paths', () => {
    const error = new ApiError({
      status: 400,
      code: 'VALIDATION_FAILED',
      message: 'Invalid',
      fieldErrors: [
        { field: 'settings.sessionLengths.2', issue: 'range' },
        { field: 'maxPeople.open', issue: 'range' },
        { field: 'customLength.max', issue: 'order' },
      ],
    });
    expect(serverErrors(error)).toEqual({
      sessionLengths: 'This value is out of range.',
      'maxPeople.open': 'This value is out of range.',
      'customLength.max': 'The longest must be more than the shortest.',
    });
    expect(serverErrors(new ApiError({ status: 500, code: 'INTERNAL', message: 'x' }))).toEqual({});
  });

  it('compares drafts with lengths sorted and unique', () => {
    const shuffled = { ...DEFAULT_SETTINGS, sessionLengths: [90, 30, 60, 45] };
    expect(normaliseSettings(shuffled).sessionLengths).toEqual([30, 45, 60, 90]);
    expect(sameSettings(shuffled, DEFAULT_SETTINGS)).toBe(true);
    expect(sameSettings({ ...DEFAULT_SETTINGS, weeklyBookingLimit: 3 }, DEFAULT_SETTINGS)).toBe(
      false,
    );
  });
});

describe('feedback formatting', () => {
  it('describes ratings in words', () => {
    expect(ratingLabel(4)).toBe('4 of 5');
    expect(averageRatingLine(4.3, 12)).toBe('Average rating 4.3 from 12 ratings');
    expect(averageRatingLine(5, 1)).toBe('Average rating 5.0 from 1 rating');
    expect(averageRatingLine(null, 0)).toBe('No ratings yet');
  });
});
