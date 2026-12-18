import {
  digestDue,
  groupDigestOf,
  keptReminderTimes,
  offeredReminders,
  reminderKept,
  remindersOffAfter,
} from './notification-choices';
import { REMINDER_RULE_DEFAULTS } from './reminder-rules';

const ROOM_OPEN_MS = 10 * 60_000;
const RULE = REMINDER_RULE_DEFAULTS.session;

describe('notification choices', () => {
  describe('session reminders', () => {
    it('offers what the reminder rules send, largest lead time first', () => {
      expect(offeredReminders(RULE, ROOM_OPEN_MS)).toEqual([
        { slot: 'first', minutes: 1440 },
        { slot: 'second', minutes: 60 },
        { slot: 'roomOpen', minutes: 10 },
      ]);
      expect(
        offeredReminders(
          { ...RULE, firstBefore: '48h', secondBefore: null, roomOpen: false },
          ROOM_OPEN_MS,
        ),
      ).toEqual([{ slot: 'first', minutes: 2880 }]);
    });

    it('keeps every offered reminder until the person turns one off', () => {
      const offered = offeredReminders(RULE, ROOM_OPEN_MS);
      expect(keptReminderTimes(offered, [])).toEqual([1440, 60, 10]);
      expect(keptReminderTimes(offered, ['second'])).toEqual([1440, 10]);
      expect(keptReminderTimes(offered, ['first', 'second', 'roomOpen'])).toEqual([]);
      expect(reminderKept(['roomOpen'], 'roomOpen')).toBe(false);
      expect(reminderKept(['roomOpen'], 'first')).toBe(true);
    });

    it('saves the offered times not chosen as off, and allows choosing none', () => {
      const offered = offeredReminders(RULE, ROOM_OPEN_MS);
      expect(remindersOffAfter(offered, [1440, 10], [])).toEqual(['second']);
      expect(remindersOffAfter(offered, [], [])).toEqual(['first', 'second', 'roomOpen']);
      expect(remindersOffAfter(offered, [1440, 60, 10], ['first'])).toEqual([]);
    });

    it('refuses a time that isn’t offered', () => {
      const offered = offeredReminders({ ...RULE, secondBefore: null }, ROOM_OPEN_MS);
      expect(remindersOffAfter(offered, [60], [])).toBeNull();
      expect(remindersOffAfter(offered, [45], [])).toBeNull();
    });

    it('keeps the earlier choice for a reminder the rules don’t send now', () => {
      const offered = offeredReminders({ ...RULE, secondBefore: null }, ROOM_OPEN_MS);
      expect(remindersOffAfter(offered, [1440], ['second'])).toEqual(['second', 'roomOpen']);
      expect(remindersOffAfter(offered, [1440, 10], [])).toEqual([]);
    });
  });

  describe('group digest', () => {
    it('reads a saved choice, instant when missing or unknown', () => {
      expect(groupDigestOf('weekly')).toBe('weekly');
      expect(groupDigestOf(null)).toBe('instant');
      expect(groupDigestOf('hourly')).toBe('instant');
    });

    it('is due at 08:00 local daily, on Monday for weekly, and at once after instant', () => {
      expect(digestDue('daily', { hour: 8, weekday: 3 })).toBe(true);
      expect(digestDue('daily', { hour: 9, weekday: 3 })).toBe(false);
      expect(digestDue('daily', { hour: 7, weekday: 3 })).toBe(false);
      expect(digestDue('weekly', { hour: 8, weekday: 0 })).toBe(true);
      expect(digestDue('weekly', { hour: 8, weekday: 1 })).toBe(false);
      expect(digestDue('instant', { hour: 15, weekday: 4 })).toBe(true);
    });
  });
});
