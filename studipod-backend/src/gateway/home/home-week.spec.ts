import { weekOf } from './home-week';

describe('weekOf', () => {
  it('runs Monday to Monday in the candidate’s time zone', () => {
    // Sunday 13 Dec 2026, 23:30 in London (winter, UTC+0).
    const week = weekOf(new Date('2026-12-13T23:30:00.000Z'), 'Europe/London');
    expect(week.startsAt.toISOString()).toBe('2026-12-07T00:00:00.000Z');
    expect(week.endsAt.toISOString()).toBe('2026-12-14T00:00:00.000Z');
    expect(week.timeZone).toBe('Europe/London');
  });

  it('starts a new week at local midnight, ahead of UTC', () => {
    // Monday 14 Dec, 00:30 in Lagos (UTC+1) is still Sunday in UTC.
    const week = weekOf(new Date('2026-12-13T23:30:00.000Z'), 'Africa/Lagos');
    expect(week.startsAt.toISOString()).toBe('2026-12-13T23:00:00.000Z');
    expect(week.endsAt.toISOString()).toBe('2026-12-20T23:00:00.000Z');
  });

  it('follows a clock change inside the week', () => {
    // Week of Monday 23 Mar 2026 in London: GMT at the start, BST at the end.
    const week = weekOf(new Date('2026-03-25T12:00:00.000Z'), 'Europe/London');
    expect(week.startsAt.toISOString()).toBe('2026-03-23T00:00:00.000Z');
    expect(week.endsAt.toISOString()).toBe('2026-03-29T23:00:00.000Z');
  });

  it('rolls over the end of the year', () => {
    const week = weekOf(new Date('2027-01-01T10:00:00.000Z'), 'Europe/London');
    expect(week.startsAt.toISOString()).toBe('2026-12-28T00:00:00.000Z');
    expect(week.endsAt.toISOString()).toBe('2027-01-04T00:00:00.000Z');
  });

  it('uses UTC without a time zone, or with one the runtime doesn’t know', () => {
    const now = new Date('2026-12-10T08:00:00.000Z');
    for (const zone of [null, 'Mars/Olympus_Mons']) {
      const week = weekOf(now, zone);
      expect(week.timeZone).toBe('UTC');
      expect(week.startsAt.toISOString()).toBe('2026-12-07T00:00:00.000Z');
    }
  });
});
