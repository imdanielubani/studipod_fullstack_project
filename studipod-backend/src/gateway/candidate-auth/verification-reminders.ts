import type { VerificationReminder } from './candidate-auth.emails';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * When unverified email sign-ups are reminded, counted from sign-up: the first reminder
 * from 24 hours, the final one from 3 days. Nothing is sent from 4 days on, so accounts
 * that were already old when this started (or while the worker was down) get no reminder.
 * The final one also waits a day after the first, so the two never arrive together.
 */
export const VERIFICATION_REMINDER_RULES = {
  firstAfterMs: DAY_MS,
  finalAfterMs: 3 * DAY_MS,
  stopAfterMs: 4 * DAY_MS,
  minGapMs: DAY_MS,
  /** The total number of reminders. */
  count: 2,
} as const;

export interface ReminderCandidate {
  readonly createdAt: Date;
  readonly verifyReminders: number;
  readonly verifyRemindedAt: Date | null;
}

/** Which reminder is due for this account now, or null. */
export function dueReminder(account: ReminderCandidate, now: Date): VerificationReminder | null {
  const rules = VERIFICATION_REMINDER_RULES;
  const age = now.getTime() - account.createdAt.getTime();
  if (age < rules.firstAfterMs || age >= rules.stopAfterMs) return null;
  if (account.verifyReminders >= rules.count) return null;
  if (age >= rules.finalAfterMs) {
    const last = account.verifyRemindedAt?.getTime();
    return last === undefined || now.getTime() - last >= rules.minGapMs ? 'final' : null;
  }
  return account.verifyReminders === 0 ? 'first' : null;
}

/** The count a reminder moves the account to, and the count it must have before. */
export function reminderStep(which: VerificationReminder): { from: number[]; to: number } {
  return which === 'first' ? { from: [0], to: 1 } : { from: [0, 1], to: 2 };
}
