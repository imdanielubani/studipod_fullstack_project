import {
  channelAllowed,
  localMinute,
  quietHoursDelayMs,
  quietHoursOf,
  resolveGroups,
} from './notification-preferences';

const MINUTE = 60_000;

describe('notification preferences', () => {
  it('treats missing rows as on and keeps account notices locked on', () => {
    const groups = resolveGroups([
      { group: 'messages', email: false, push: true },
      { group: 'account', email: false, push: false },
    ]);
    expect(groups).toEqual([
      { group: 'messages', email: false, push: true, canChange: true },
      { group: 'groups', email: true, push: true, canChange: true },
      { group: 'sessions', email: true, push: true, canChange: true },
      { group: 'partners', email: true, push: true, canChange: true },
      { group: 'reminders', email: true, push: true, canChange: true },
      { group: 'announcements', email: true, push: true, canChange: true },
      { group: 'account', email: true, push: true, canChange: false },
      { group: 'updates', email: true, push: true, canChange: true },
      { group: 'feed', email: true, push: true, canChange: true },
      { group: 'resources', email: false, push: true, canChange: true },
      { group: 'billing', email: true, push: true, canChange: true },
    ]);
  });

  it('allows a channel only when the person wants it; in-app and account always', () => {
    const groups = resolveGroups([{ group: 'sessions', email: false, push: false }]);
    expect(channelAllowed(groups, 'sessions', 'email')).toBe(false);
    expect(channelAllowed(groups, 'sessions', 'push')).toBe(false);
    expect(channelAllowed(groups, 'sessions', 'inApp')).toBe(true);
    expect(channelAllowed(groups, 'messages', 'push')).toBe(true);
    expect(channelAllowed(groups, 'account', 'email')).toBe(true);
  });

  it('lets people turn partner requests and news from StudiPod off by channel', () => {
    const groups = resolveGroups([
      { group: 'partners', email: false, push: true },
      { group: 'announcements', email: true, push: false },
    ]);
    expect(channelAllowed(groups, 'partners', 'email')).toBe(false);
    expect(channelAllowed(groups, 'partners', 'push')).toBe(true);
    expect(channelAllowed(groups, 'announcements', 'push')).toBe(false);
    expect(channelAllowed(groups, 'announcements', 'inApp')).toBe(true);
  });

  it('reads quiet hours only when both ends are valid times', () => {
    expect(quietHoursOf({ quietStart: '22:00', quietEnd: '07:00' })).toEqual({
      start: '22:00',
      end: '07:00',
    });
    expect(quietHoursOf({ quietStart: '22:00', quietEnd: null })).toBeNull();
    expect(quietHoursOf({ quietStart: '25:00', quietEnd: '07:00' })).toBeNull();
    expect(quietHoursOf(null)).toBeNull();
  });

  it('waits until quiet hours that cross midnight are over', () => {
    const quiet = { start: '22:00', end: '07:00' };
    expect(quietHoursDelayMs(new Date('2026-12-12T23:30:00Z'), quiet, 'UTC')).toBe(450 * MINUTE);
    expect(quietHoursDelayMs(new Date('2026-12-12T06:59:00Z'), quiet, 'UTC')).toBe(MINUTE);
    expect(quietHoursDelayMs(new Date('2026-12-12T07:00:00Z'), quiet, 'UTC')).toBe(0);
    expect(quietHoursDelayMs(new Date('2026-12-12T12:00:00Z'), quiet, 'UTC')).toBe(0);
  });

  it('handles quiet hours within one day, and none', () => {
    const quiet = { start: '13:00', end: '14:00' };
    expect(quietHoursDelayMs(new Date('2026-12-12T13:15:00Z'), quiet, null)).toBe(45 * MINUTE);
    expect(quietHoursDelayMs(new Date('2026-12-12T13:15:00Z'), null, null)).toBe(0);
  });

  it('uses the person’s time zone', () => {
    // 21:30 UTC is 22:30 in Lagos (UTC+1): inside 22:00 to 07:00.
    const at = new Date('2026-12-12T21:30:00Z');
    expect(localMinute(at, 'Africa/Lagos')).toBe(22 * 60 + 30);
    expect(quietHoursDelayMs(at, { start: '22:00', end: '07:00' }, 'Africa/Lagos')).toBe(
      510 * MINUTE,
    );
    expect(localMinute(at, 'Not/AZone')).toBe(21 * 60 + 30);
  });
});
