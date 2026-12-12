import {
  REMINDER_RULE_DEFAULTS,
  checkRule,
  offsetMs,
  reminderTimes,
  resolveRule,
} from './reminder-rules';

const HOUR = 3_600_000;

describe('reminder rules', () => {
  it('accepts the defaults', () => {
    expect(checkRule('session', REMINDER_RULE_DEFAULTS.session)).toBeNull();
    expect(checkRule('inactivity', REMINDER_RULE_DEFAULTS.inactivity)).toBeNull();
    expect(checkRule('billing', REMINDER_RULE_DEFAULTS.billing)).toBeNull();
  });

  it('accepts every first and second reminder pair the options allow, or no second', () => {
    const base = REMINDER_RULE_DEFAULTS.session;
    for (const firstBefore of ['48h', '24h', '12h', '6h']) {
      for (const secondBefore of ['2h', '1h', '30m', null]) {
        expect(checkRule('session', { ...base, firstBefore, secondBefore })).toBeNull();
      }
    }
  });

  it('rejects values outside the options and unknown fields', () => {
    const base = REMINDER_RULE_DEFAULTS.session;
    expect(checkRule('session', { ...base, firstBefore: '3h' })).toEqual({
      field: 'firstBefore',
      problem: 'invalid',
    });
    expect(checkRule('session', { ...base, secondBefore: '6h' })).toEqual({
      field: 'secondBefore',
      problem: 'invalid',
    });
    expect(checkRule('session', { ...base, roomOpen: 'yes' })).toEqual({
      field: 'roomOpen',
      problem: 'invalid',
    });
    expect(checkRule('session', { ...base, extra: true })).toEqual({
      field: 'extra',
      problem: 'invalid',
    });
    expect(
      checkRule('inactivity', { ...REMINDER_RULE_DEFAULTS.inactivity, comeBackAfterDays: 2 }),
    ).toEqual({ field: 'comeBackAfterDays', problem: 'invalid' });
    expect(
      checkRule('inactivity', { ...REMINDER_RULE_DEFAULTS.inactivity, comeBackAfterDays: 14.5 }),
    ).toEqual({ field: 'comeBackAfterDays', problem: 'invalid' });
  });

  it('converts offsets to milliseconds', () => {
    expect(offsetMs('2h')).toBe(2 * HOUR);
    expect(offsetMs('30m')).toBe(HOUR / 2);
    expect(() => offsetMs('soon')).toThrow();
  });

  it('falls back to the defaults for missing or broken saved settings', () => {
    expect(resolveRule('session', null)).toEqual(REMINDER_RULE_DEFAULTS.session);
    expect(resolveRule('session', { firstBefore: '48h' })).toEqual({
      ...REMINDER_RULE_DEFAULTS.session,
      firstBefore: '48h',
    });
    expect(resolveRule('session', { firstBefore: 'never' })).toEqual(
      REMINDER_RULE_DEFAULTS.session,
    );
    expect(resolveRule('inactivity', [1, 2])).toEqual(REMINDER_RULE_DEFAULTS.inactivity);
  });

  it('works out when each reminder goes', () => {
    const startsAt = new Date('2026-12-20T18:00:00Z');
    const times = reminderTimes(startsAt, REMINDER_RULE_DEFAULTS.session, 10 * 60_000);
    expect(times.first.toISOString()).toBe('2026-12-19T18:00:00.000Z');
    expect(times.second?.toISOString()).toBe('2026-12-20T17:00:00.000Z');
    expect(times.roomOpen?.toISOString()).toBe('2026-12-20T17:50:00.000Z');
    const none = reminderTimes(
      startsAt,
      { ...REMINDER_RULE_DEFAULTS.session, secondBefore: null, roomOpen: false },
      10 * 60_000,
    );
    expect(none.second).toBeNull();
    expect(none.roomOpen).toBeNull();
  });
});
