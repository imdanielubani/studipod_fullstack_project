import { describe, expect, it } from 'vitest';

import {
  QUIET_HOUR_TIMES,
  quietHourOptions,
} from '@/features/notifications/lib/quiet-hours-options';

describe('quietHourOptions', () => {
  it('offers every half hour with 24-hour values and 12-hour labels', () => {
    const options = quietHourOptions();
    expect(QUIET_HOUR_TIMES).toHaveLength(48);
    expect(options).toHaveLength(48);
    expect(options[0]).toEqual({ value: '00:00', label: '12:00 AM' });
    expect(options[1]).toEqual({ value: '00:30', label: '12:30 AM' });
    expect(options.find((option) => option.value === '12:00')?.label).toBe('12:00 PM');
    expect(options.find((option) => option.value === '22:00')?.label).toBe('10:00 PM');
    expect(options.at(-1)).toEqual({ value: '23:30', label: '11:30 PM' });
  });

  it('keeps saved times off the half hour, in order, once each', () => {
    const options = quietHourOptions(['06:45', '22:00', '06:45', '']);
    expect(options).toHaveLength(49);
    const index = options.findIndex((option) => option.value === '06:45');
    expect(options[index - 1]?.value).toBe('06:30');
    expect(options[index]?.label).toBe('6:45 AM');
    expect(options[index + 1]?.value).toBe('07:00');
  });
});
