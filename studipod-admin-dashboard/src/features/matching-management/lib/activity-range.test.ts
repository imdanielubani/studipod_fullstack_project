import { describe, expect, it } from 'vitest';

import {
  activityBuckets,
  activityQueryFrom,
  customRangeErrors,
  formatRange,
} from './activity-range';

const NOW = new Date('2026-12-12T14:30:00.000Z');

describe('activity range', () => {
  it('reads the period from the address, defaulting to 30 days', () => {
    expect(activityQueryFrom(new URLSearchParams(''), NOW)).toEqual({ period: '30d' });
    expect(activityQueryFrom(new URLSearchParams('period=today'), NOW)).toEqual({
      period: 'today',
    });
    expect(activityQueryFrom(new URLSearchParams('period=1y'), NOW)).toEqual({ period: '30d' });
  });

  it('waits for a valid custom range', () => {
    expect(activityQueryFrom(new URLSearchParams('period=custom'), NOW)).toBeNull();
    expect(
      activityQueryFrom(new URLSearchParams('period=custom&from=2026-11-05&to=2026-11-01'), NOW),
    ).toBeNull();
    expect(
      activityQueryFrom(new URLSearchParams('period=custom&from=2026-11-01&to=2026-11-05'), NOW),
    ).toEqual({ period: 'custom', from: '2026-11-01', to: '2026-11-05' });
  });

  it('explains what is wrong with a custom range', () => {
    expect(customRangeErrors('', '', NOW)).toEqual({
      from: 'Choose a start date.',
      to: 'Choose an end date.',
    });
    expect(customRangeErrors('2026-12-01', '2026-12-13', NOW).to).toBe(
      'The end date can’t be in the future.',
    );
    expect(customRangeErrors('2025-01-01', '2026-12-01', NOW).from).toBe(
      'Choose 366 days or fewer.',
    );
    expect(customRangeErrors('2026-12-01', '2026-12-12', NOW)).toEqual({});
  });

  it('buckets one day by hour and longer ranges by day, like the backend', () => {
    expect(activityBuckets({ period: 'today' }, NOW)).toMatchObject({ bucket: 'hour' });
    expect(activityBuckets({ period: 'today' }, NOW).starts).toHaveLength(15);
    expect(activityBuckets({ period: '7d' }, NOW).starts).toHaveLength(7);
    const day = activityBuckets({ period: 'custom', from: '2026-11-03', to: '2026-11-03' }, NOW);
    expect(day.bucket).toBe('hour');
    expect(day.starts).toHaveLength(24);
  });

  it('formats a range for people', () => {
    expect(formatRange('2026-11-01', '2026-11-30')).toBe('1 Nov 2026 to 30 Nov 2026');
    expect(formatRange('2026-11-03', '2026-11-03')).toBe('3 Nov 2026');
  });
});
