import { describe, expect, it } from 'vitest';

import {
  lastSeenOf,
  presenceLabel,
  presenceStatusOf,
  presenceText,
  type PresenceWords,
} from '@/lib/presence/presence-status';

const NOW = new Date(2026, 11, 16, 15, 0).getTime();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const WORDS: PresenceWords = {
  online: 'Online',
  offline: 'Offline',
  lastSeen: (when) => `Last seen ${when}`,
  onlineLabel: (name) => `${name} is online`,
  offlineLabel: (name) => `${name} is offline`,
  lastSeenLabel: (name, when) => `${name} is offline, last seen ${when}`,
};

describe('lastSeenOf', () => {
  it('reads like a person would say it', () => {
    expect(lastSeenOf(NOW - 20_000, NOW)).toBe('just now');
    expect(lastSeenOf(NOW - 12 * MINUTE, NOW)).toBe('12 min ago');
    expect(lastSeenOf(NOW - 2 * HOUR, NOW)).toBe('today at 1:00 PM');
    expect(lastSeenOf(new Date(2026, 11, 15, 9, 30).getTime(), NOW)).toBe('yesterday at 9:30 AM');
    expect(lastSeenOf(new Date(2026, 11, 12, 8, 0).getTime(), NOW)).toBe('on Sat');
    expect(lastSeenOf(new Date(2026, 10, 4, 8, 0).getTime(), NOW)).toBe('on 4 Nov');
  });

  it('never says a time in the future', () => {
    expect(lastSeenOf(NOW + 5 * MINUTE, NOW)).toBe('just now');
  });
});

describe('presenceStatusOf', () => {
  it('shows online, offline with a time, offline without one, or nothing', () => {
    expect(presenceStatusOf({ visible: true, isOnline: true, lastSeenAt: null })).toEqual({
      state: 'online',
    });
    const at = new Date(NOW - 2 * HOUR).toISOString();
    expect(presenceStatusOf({ visible: true, isOnline: false, lastSeenAt: at })).toEqual({
      state: 'offline',
      lastSeenMs: NOW - 2 * HOUR,
    });
    expect(presenceStatusOf({ visible: true, isOnline: false, lastSeenAt: null })).toEqual({
      state: 'offline',
      lastSeenMs: null,
    });
    expect(presenceStatusOf({ visible: true, isOnline: false, lastSeenAt: 'nonsense' })).toEqual({
      state: 'offline',
      lastSeenMs: null,
    });
  });

  it('says nothing at all, not even Offline, when the status is hidden', () => {
    expect(
      presenceStatusOf({ visible: false, isOnline: false, lastSeenAt: '2026-12-16T10:00:00Z' }),
    ).toBeNull();
  });
});

describe('presenceText and presenceLabel', () => {
  it('words each status, with the name for screen readers', () => {
    const online = { state: 'online' } as const;
    const seen = { state: 'offline', lastSeenMs: NOW - 2 * HOUR } as const;
    const unknown = { state: 'offline', lastSeenMs: null } as const;
    expect(presenceText(online, WORDS, NOW)).toBe('Online');
    expect(presenceText(seen, WORDS, NOW)).toBe('Last seen today at 1:00 PM');
    expect(presenceText(unknown, WORDS, NOW)).toBe('Offline');
    expect(presenceText(null, WORDS, NOW)).toBeNull();
    expect(presenceLabel(online, 'Sarah Okafor', WORDS, NOW)).toBe('Sarah Okafor is online');
    expect(presenceLabel(seen, 'Sarah Okafor', WORDS, NOW)).toBe(
      'Sarah Okafor is offline, last seen today at 1:00 PM',
    );
    expect(presenceLabel(unknown, 'Sarah Okafor', WORDS, NOW)).toBe('Sarah Okafor is offline');
    expect(presenceLabel(null, 'Sarah Okafor', WORDS, NOW)).toBeNull();
  });

  it('moves on as time passes', () => {
    const seen = { state: 'offline', lastSeenMs: NOW - 5 * MINUTE } as const;
    expect(presenceText(seen, WORDS, NOW)).toBe('Last seen 5 min ago');
    expect(presenceText(seen, WORDS, NOW + MINUTE)).toBe('Last seen 6 min ago');
  });
});
