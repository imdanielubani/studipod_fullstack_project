import { intersect, slotsWithin, subtract, windowsInUtc, zonedToUtc } from './free-times';

const MINUTE = 60_000;
const t = (iso: string) => new Date(iso).getTime();

describe('zonedToUtc', () => {
  it('turns wall-clock times into UTC in each time zone', () => {
    expect(zonedToUtc('2027-01-14', '18:00', 'Europe/London')?.toISOString()).toBe(
      '2027-01-14T18:00:00.000Z',
    );
    expect(zonedToUtc('2027-07-14', '18:00', 'Europe/London')?.toISOString()).toBe(
      '2027-07-14T17:00:00.000Z',
    );
    expect(zonedToUtc('2027-07-14', '18:00', 'Africa/Lagos')?.toISOString()).toBe(
      '2027-07-14T17:00:00.000Z',
    );
  });

  it('handles the day the clocks change', () => {
    // London moves to summer time at 01:00 UTC on 28 March 2027.
    expect(zonedToUtc('2027-03-28', '09:00', 'Europe/London')?.toISOString()).toBe(
      '2027-03-28T08:00:00.000Z',
    );
  });

  it('rejects bad input', () => {
    expect(zonedToUtc('2027-13-40x', '18:00', 'Europe/London')).toBeNull();
    expect(zonedToUtc('2027-01-14', '25:00', 'Europe/London')).toBeNull();
    expect(zonedToUtc('2027-01-14', '18:00', 'Not/AZone')).toBeNull();
  });
});

describe('free times', () => {
  const london = windowsInUtc(
    [
      { date: '2027-01-14', start: '18:00', end: '21:00' },
      { date: '2027-01-15', start: '09:00', end: '12:00' },
    ],
    'Europe/London',
  );
  const lagos = windowsInUtc(
    [{ date: '2027-01-14', start: '20:00', end: '23:00' }],
    'Africa/Lagos',
  );

  it('finds where both candidates are free, each in their own zone', () => {
    // Lagos 20:00 to 23:00 is 19:00 to 22:00 UTC; London 18:00 to 21:00 is UTC.
    expect(intersect(london, lagos)).toEqual([
      { start: t('2027-01-14T19:00:00Z'), end: t('2027-01-14T21:00:00Z') },
    ]);
  });

  it('takes confirmed sessions out', () => {
    const free = [{ start: t('2027-01-14T18:00:00Z'), end: t('2027-01-14T21:00:00Z') }];
    const busy = [{ start: t('2027-01-14T19:00:00Z'), end: t('2027-01-14T19:30:00Z') }];
    expect(subtract(free, busy)).toEqual([
      { start: t('2027-01-14T18:00:00Z'), end: t('2027-01-14T19:00:00Z') },
      { start: t('2027-01-14T19:30:00Z'), end: t('2027-01-14T21:00:00Z') },
    ]);
  });

  it('cuts back-to-back slots on a quarter hour, from a given moment, up to a limit', () => {
    const free = [{ start: t('2027-01-14T18:05:00Z'), end: t('2027-01-14T21:00:00Z') }];
    const slots = slotsWithin(free, 60, t('2027-01-14T18:00:00Z'), 15, 20);
    expect(slots.map((slot) => new Date(slot.start).toISOString())).toEqual([
      '2027-01-14T18:15:00.000Z',
      '2027-01-14T19:15:00.000Z',
    ]);
    expect(slotsWithin(free, 30, 0, 15, 2)).toHaveLength(2);
    expect(slotsWithin(free, 30, t('2027-01-14T20:40:00Z'), 15, 20)).toEqual([]);
    expect(slots[0]!.end - slots[0]!.start).toBe(60 * MINUTE);
  });
});
