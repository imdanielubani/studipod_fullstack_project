import { describe, expect, it } from 'vitest';

import { ApiError } from '@/services/http/api-error';

import { DEFAULT_SETTINGS } from '@tests/fixtures/matching-management/mock-matching-api';
import { formatReplyTime, serverErrors, settingsErrors, weightTotal } from './rules';

describe('settingsErrors', () => {
  it('accepts the default rules', () => {
    expect(settingsErrors(DEFAULT_SETTINGS)).toEqual({});
    expect(weightTotal(DEFAULT_SETTINGS.weights)).toBe(100);
  });

  it('needs the weights to add up to 100', () => {
    const errors = settingsErrors({
      ...DEFAULT_SETTINGS,
      weights: { ...DEFAULT_SETTINGS.weights, exam: 35 },
    });
    expect(errors.weights).toBe('The weights add up to 110%. Make them add up to 100%.');
  });

  it('needs the ratings in order and the minimum below Good', () => {
    const errors = settingsErrors({
      ...DEFAULT_SETTINGS,
      ratings: { excellent: 70, veryGood: 75, good: 60 },
      minimumScore: 60,
    });
    expect(errors.ratings).toBe('Each rating needs a higher score than the one below it.');
    expect(errors.minimumScore).toBe('Keep the minimum below the Good match score (60%).');
  });

  it('checks each limit and keeps Best match on', () => {
    const errors = settingsErrors({
      ...DEFAULT_SETTINGS,
      pageSize: 40,
      requestExpiryDays: Number.NaN,
      sortOptions: ['online'],
    });
    expect(errors.pageSize).toBe('Use a whole number from 6 to 24 cards.');
    expect(errors.requestExpiryDays).toBe('Use a whole number from 1 to 30 days.');
    expect(errors.sortOptions).toBe('Best match must stay on.');
  });
});

describe('serverErrors', () => {
  it('maps VALIDATION_FAILED details to fields', () => {
    const error = new ApiError({
      status: 400,
      code: 'VALIDATION_FAILED',
      message: 'Invalid',
      fieldErrors: [
        { field: 'weights', issue: 'sum' },
        { field: 'ratings.good', issue: 'range' },
        { field: 'sortOptions', issue: 'must_include_best' },
      ],
    });
    expect(serverErrors(error)).toEqual({
      weights: 'The weights must add up to 100%.',
      'ratings.good': 'This value is out of range.',
      sortOptions: 'Best match must stay on.',
    });
  });

  it('ignores other errors', () => {
    expect(serverErrors(new Error('offline'))).toEqual({});
  });
});

describe('formatReplyTime', () => {
  it('reads naturally', () => {
    expect(formatReplyTime(null)).toBe('Not enough replies yet');
    expect(formatReplyTime(0.5)).toBe('30 minutes');
    expect(formatReplyTime(1)).toBe('1 hour');
    expect(formatReplyTime(5.54)).toBe('5.5 hours');
  });
});
