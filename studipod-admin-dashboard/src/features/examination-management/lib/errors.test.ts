import { describe, expect, it } from 'vitest';

import { ApiError } from '@/services/http/api-error';

import { pageNumbers } from '../components/shared/data-list';
import { fieldErrorsFrom, inUseFrom, isAlreadyResolved } from './errors';
import {
  countryInSentence,
  declineReasonLabel,
  formatAge,
  plural,
  shortCountryName,
} from './format';

describe('fieldErrorsFrom', () => {
  it('puts a duplicate on the field named in meta', () => {
    const error = new ApiError({
      status: 409,
      code: 'CATALOGUE_DUPLICATE',
      message: 'Final FRCA is already in the list for United Kingdom.',
      meta: { field: 'name' },
      fieldErrors: [{ field: 'name', issue: 'duplicate' }],
    });
    expect(fieldErrorsFrom(error)).toEqual({
      name: 'Final FRCA is already in the list for United Kingdom.',
    });
  });

  it('puts an invalid value on details[0].field, mapped through aliases', () => {
    const error = new ApiError({
      status: 422,
      code: 'CATALOGUE_INVALID',
      message: 'That time zone doesn’t exist.',
      fieldErrors: [{ field: 'timezones[0].id', issue: 'unknownTimeZone' }],
    });
    expect(fieldErrorsFrom(error)).toEqual({ timezones: 'That time zone doesn’t exist.' });
    expect(fieldErrorsFrom(error, { timezones: 'zone' })).toEqual({
      zone: 'That time zone doesn’t exist.',
    });
  });

  it('ignores errors that are not about a field', () => {
    expect(
      fieldErrorsFrom(new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'x' })),
    ).toBeNull();
    expect(fieldErrorsFrom(new Error('x'))).toBeNull();
  });
});

describe('inUseFrom and isAlreadyResolved', () => {
  it('reads the in-use counts and the resolved conflict', () => {
    const inUse = new ApiError({
      status: 409,
      code: 'CATALOGUE_IN_USE',
      message: 'x',
      meta: { candidates: 12 },
    });
    expect(inUseFrom(inUse)).toEqual({ candidates: 12 });
    expect(
      inUseFrom(new ApiError({ status: 409, code: 'CATALOGUE_DUPLICATE', message: 'x' })),
    ).toBeNull();
    expect(
      isAlreadyResolved(
        new ApiError({ status: 409, code: 'REQUEST_ALREADY_RESOLVED', message: 'x' }),
      ),
    ).toBe(true);
  });
});

describe('format helpers', () => {
  it('pluralises and formats counts', () => {
    expect(plural(1, 'candidate')).toBe('1 candidate');
    expect(plural(1284, 'candidate')).toBe('1,284 candidates');
    expect(plural(2, 'country', 'countries')).toBe('2 countries');
  });

  it('describes the age of the oldest request', () => {
    const now = new Date('2026-12-02T12:00:00Z');
    expect(formatAge('2026-11-18T09:00:00Z', now)).toBe('14 days');
    expect(formatAge(null, now)).toBe('None');
  });

  it('labels decline reasons by type', () => {
    expect(declineReasonLabel('not-supported', 'exam')).toBe('Not an exam we support');
    expect(declineReasonLabel('spam-or-unclear', 'profession')).toBe('Spam or unclear');
  });

  it('puts "the" before country names that take it', () => {
    expect(countryInSentence('United Kingdom')).toBe('the United Kingdom');
    expect(countryInSentence('United States')).toBe('the United States');
    expect(countryInSentence('Philippines')).toBe('the Philippines');
    expect(countryInSentence('Nigeria')).toBe('Nigeria');
  });

  it('shortens country names for tight spaces', () => {
    expect(shortCountryName('gb')).toBe('UK');
    expect(shortCountryName('US')).toBe('US');
  });

  it('collapses long page ranges', () => {
    expect(pageNumbers(1, 6)).toEqual([1, 2, 'gap', 6]);
    expect(pageNumbers(4, 6)).toEqual([1, 'gap', 3, 4, 5, 6]);
    expect(pageNumbers(1, 1)).toEqual([1]);
  });
});
