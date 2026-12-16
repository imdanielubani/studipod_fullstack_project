import { checkTemplate, getEntry, hrefFor, NOTIFICATION_KEYS } from './notification-catalogue';
import { checkRule, REMINDER_RULE_DEFAULTS, resolveRule } from './reminder-rules';

describe('"Rate your session" in the catalogue', () => {
  it('is a sessions notice, in-app and push, with no email', () => {
    expect(NOTIFICATION_KEYS).toContain('session.feedback');
    const entry = getEntry('session.feedback');
    expect(entry).toMatchObject({
      group: 'sessions',
      channels: ['inApp', 'push'],
      isAlwaysOn: false,
      emailTemplate: null,
    });
    for (const channel of ['inApp', 'push'] as const) {
      const copy = entry.defaults[channel];
      expect(copy).toBeDefined();
      if (copy) expect(checkTemplate(channel, copy)).toBeNull();
    }
  });

  it('opens the feedback screen of the session', () => {
    expect(hrefFor('session.feedback', { sessionId: 's1' })).toBe('/sessions/s1/feedback');
    expect(hrefFor('session.reminder', { sessionId: 's1' })).toBe('/sessions');
  });
});

describe('Reminder rules › Session › rateSession', () => {
  it('is on by default and must be a boolean', () => {
    expect(REMINDER_RULE_DEFAULTS.session.rateSession).toBe(true);
    expect(checkRule('session', { ...REMINDER_RULE_DEFAULTS.session, rateSession: 'yes' })).toEqual(
      { field: 'rateSession', problem: 'invalid' },
    );
  });

  it('keeps saved rules from before the switch existed working', () => {
    const older = Object.fromEntries(
      Object.entries(REMINDER_RULE_DEFAULTS.session).filter(([field]) => field !== 'rateSession'),
    );
    expect(resolveRule('session', { ...older, roomOpen: false })).toMatchObject({
      roomOpen: false,
      rateSession: true,
    });
    expect(resolveRule('session', { ...older, rateSession: false }).rateSession).toBe(false);
  });
});
