import { describe, expect, it } from 'vitest';

import { hoursAgo, isFresh } from '@/features/feed/lib/expiry';

describe('24 hour lifetime in the Feed and Reels', () => {
  it('reads the "ago" labels', () => {
    expect(hoursAgo('Just now')).toBe(0);
    expect(hoursAgo('now')).toBe(0);
    expect(hoursAgo('9 mins ago')).toBe(0.15);
    expect(hoursAgo('6m')).toBe(0.1);
    expect(hoursAgo('an hour ago')).toBe(1);
    expect(hoursAgo('5 hours ago')).toBe(5);
    expect(hoursAgo('Yesterday')).toBe(24);
    expect(hoursAgo('1 day ago')).toBe(24);
    expect(hoursAgo('3 days ago')).toBe(72);
    expect(hoursAgo('25 November')).toBe(Number.POSITIVE_INFINITY);
  });

  it('keeps things for 24 hours, then drops them', () => {
    expect(isFresh({ ago: '23 hours ago' })).toBe(true);
    expect(isFresh({ ago: '1 day ago' })).toBe(false);
    const now = Date.parse('2026-12-18T12:00:00Z');
    expect(isFresh({ ago: 'Just now', postedAt: '2026-12-17T12:30:00Z' }, now)).toBe(true);
    expect(isFresh({ ago: 'Just now', postedAt: '2026-12-17T11:59:00Z' }, now)).toBe(false);
  });
});
