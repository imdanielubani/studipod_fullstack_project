import { dueReminder, reminderStep } from './verification-reminders';

const NOW = new Date('2026-12-13T12:00:00.000Z');
const HOUR = 60 * 60 * 1000;

function account(ageHours: number, verifyReminders = 0, lastReminderHoursAgo?: number) {
  return {
    createdAt: new Date(NOW.getTime() - ageHours * HOUR),
    verifyReminders,
    verifyRemindedAt:
      lastReminderHoursAgo === undefined
        ? null
        : new Date(NOW.getTime() - lastReminderHoursAgo * HOUR),
  };
}

describe('dueReminder', () => {
  it('sends nothing in the first 24 hours', () => {
    expect(dueReminder(account(0), NOW)).toBeNull();
    expect(dueReminder(account(23.9), NOW)).toBeNull();
  });

  it('sends the first reminder from 24 hours until 3 days', () => {
    expect(dueReminder(account(24), NOW)).toBe('first');
    expect(dueReminder(account(71.9), NOW)).toBe('first');
  });

  it('never sends the first reminder twice', () => {
    expect(dueReminder(account(30, 1, 6), NOW)).toBeNull();
  });

  it('sends the final reminder from 3 days, a day or more after the first', () => {
    expect(dueReminder(account(72, 1, 48), NOW)).toBe('final');
    expect(dueReminder(account(80, 1, 24), NOW)).toBe('final');
  });

  it('waits a day after the first reminder before the final one', () => {
    expect(dueReminder(account(73, 1, 2), NOW)).toBeNull();
  });

  it('sends only the final reminder when the first was missed', () => {
    expect(dueReminder(account(75, 0), NOW)).toBe('final');
  });

  it('sends nothing after both reminders', () => {
    expect(dueReminder(account(80, 2, 30), NOW)).toBeNull();
  });

  it('sends nothing from 4 days on, so old sign-ups are never reminded', () => {
    expect(dueReminder(account(96), NOW)).toBeNull();
    expect(dueReminder(account(500, 1, 400), NOW)).toBeNull();
  });
});

describe('reminderStep', () => {
  it('claims the first reminder from 0 and the final one from 0 or 1', () => {
    expect(reminderStep('first')).toEqual({ from: [0], to: 1 });
    expect(reminderStep('final')).toEqual({ from: [0, 1], to: 2 });
  });
});
