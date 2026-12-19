import { describe, expect, it } from 'vitest';

import { signInMethodsSchema } from '@/features/settings/api/account/http-account-api';
import {
  parseCalendarReturn,
  withoutCalendarReturn,
} from '@/features/settings/lib/calendar-return';
import { visibleSignInProviders } from '@/features/settings/lib/sign-in-rows';

const linked = (provider: 'apple' | 'google') => ({ provider });

describe('Connected accounts › which log-in rows show', () => {
  it('shows Apple and Google while nothing is connected (email and password)', () => {
    expect(visibleSignInProviders([])).toEqual(['apple', 'google']);
  });

  it('shows only the connected one: Google for Google, Apple for Apple', () => {
    expect(visibleSignInProviders([linked('google')])).toEqual(['google']);
    expect(visibleSignInProviders([linked('apple')])).toEqual(['apple']);
  });

  it('keeps both when both are connected, so one can be disconnected', () => {
    expect(visibleSignInProviders([linked('google'), linked('apple')])).toEqual([
      'apple',
      'google',
    ]);
  });

  it('works the rows out when the API doesn’t say', () => {
    const parsed = signInMethodsSchema.parse({
      email: 'daniel.ubani@nhs.net',
      hasPassword: false,
      linked: [
        {
          id: 'i-1',
          provider: 'apple',
          email: 'x7k2q9mz4p@privaterelay.appleid.com',
          linkedAt: '2026-11-01T09:00:00.000Z',
          lastUsedAt: '2026-11-02T09:00:00.000Z',
        },
      ],
    });
    expect(parsed.providers).toEqual(['apple']);
    const told = signInMethodsSchema.parse({
      email: 'daniel.ubani@nhs.net',
      hasPassword: true,
      linked: [],
      providers: ['google'],
    });
    expect(told.providers).toEqual(['google']);
  });
});

describe('Back from Google or Microsoft', () => {
  it('reads a connected calendar', () => {
    expect(parseCalendarReturn(new URLSearchParams('calendar=google&status=connected'))).toEqual({
      provider: 'google',
      outcome: 'connected',
    });
  });

  it('reads why it didn’t connect, treating anything unknown as failed', () => {
    expect(
      parseCalendarReturn(new URLSearchParams('calendar=microsoft&status=error&reason=denied')),
    ).toEqual({ provider: 'microsoft', outcome: 'error', reason: 'denied' });
    expect(
      parseCalendarReturn(new URLSearchParams('calendar=google&status=error&reason=odd')),
    ).toEqual({ provider: 'google', outcome: 'error', reason: 'failed' });
  });

  it('ignores addresses that aren’t a calendar return', () => {
    expect(parseCalendarReturn(new URLSearchParams(''))).toBeNull();
    expect(parseCalendarReturn(new URLSearchParams('calendar=icloud&status=connected'))).toBeNull();
    expect(parseCalendarReturn(new URLSearchParams('calendar=google&status=maybe'))).toBeNull();
  });

  it('removes only the return from the address', () => {
    expect(withoutCalendarReturn('calendar=google&status=connected')).toBe('');
    expect(withoutCalendarReturn('tab=x&calendar=google&status=error&reason=denied')).toBe(
      '?tab=x',
    );
  });
});
