import { offsetMs, type SessionRule } from './reminder-rules';

// Settings › Notifications choices beyond email and push: which session reminders a person
// keeps ("Remind me") and how study group update emails come (one by one, or a digest).

/** The reminders of a booked session, as the admin reminder rules name them. */
export const REMINDER_SLOTS = ['first', 'second', 'roomOpen'] as const;
export type ReminderSlot = (typeof REMINDER_SLOTS)[number];

export const GROUP_DIGESTS = ['instant', 'daily', 'weekly'] as const;
export type GroupDigest = (typeof GROUP_DIGESTS)[number];

/** Daily and weekly digests go at this hour, in the person's time zone (weekly on Monday). */
export const DIGEST_HOUR = 8;
/** At most this many updates are listed in one digest; the rest are counted. */
export const DIGEST_MAX_ITEMS = 30;

export interface OfferedReminder {
  readonly slot: ReminderSlot;
  readonly minutes: number;
}

const MINUTE_MS = 60_000;

/** The reminders the rule sends now, largest lead time first. */
export function offeredReminders(rule: SessionRule, roomOpenBeforeMs: number): OfferedReminder[] {
  const offered: OfferedReminder[] = [
    { slot: 'first', minutes: offsetMs(rule.firstBefore) / MINUTE_MS },
  ];
  if (rule.secondBefore) {
    offered.push({ slot: 'second', minutes: offsetMs(rule.secondBefore) / MINUTE_MS });
  }
  if (rule.roomOpen) offered.push({ slot: 'roomOpen', minutes: roomOpenBeforeMs / MINUTE_MS });
  return offered.sort((a, b) => b.minutes - a.minutes);
}

/** The lead times (minutes) the person still gets: offered and not turned off. */
export function keptReminderTimes(
  offered: readonly OfferedReminder[],
  off: readonly string[],
): number[] {
  return offered.filter((item) => !off.includes(item.slot)).map((item) => item.minutes);
}

/** Whether this reminder of a session goes to the person (they didn't turn it off). */
export function reminderKept(off: readonly string[], slot: ReminderSlot): boolean {
  return !off.includes(slot);
}

/**
 * The slots to save as off after the person chose `minutes` from what is offered: every
 * offered slot not chosen, plus slots turned off earlier that aren't offered now (so a
 * reminder the administrator turns back on stays the way the person left it). Null when a
 * chosen time isn't offered.
 */
export function remindersOffAfter(
  offered: readonly OfferedReminder[],
  minutes: readonly number[],
  previousOff: readonly string[],
): ReminderSlot[] | null {
  const offeredMinutes = new Set(offered.map((item) => item.minutes));
  if (minutes.some((value) => !offeredMinutes.has(value))) return null;
  const offeredSlots = new Set<string>(offered.map((item) => item.slot));
  const off = new Set<ReminderSlot>(
    REMINDER_SLOTS.filter((slot) => previousOff.includes(slot) && !offeredSlots.has(slot)),
  );
  for (const item of offered) if (!minutes.includes(item.minutes)) off.add(item.slot);
  return REMINDER_SLOTS.filter((slot) => off.has(slot));
}

/** A saved digest choice, or "instant" when missing or unknown. */
export function groupDigestOf(value: string | null | undefined): GroupDigest {
  return (GROUP_DIGESTS as readonly string[]).includes(value ?? '')
    ? (value as GroupDigest)
    : 'instant';
}

/** Whether a held digest goes in this run: 08:00 local daily, or Monday 08:00 for weekly. */
export function digestDue(
  digest: GroupDigest,
  local: { readonly hour: number; readonly weekday: number },
): boolean {
  // Changed back to "instant": what was held goes in the next run.
  if (digest === 'instant') return true;
  if (local.hour !== DIGEST_HOUR) return false;
  return digest === 'daily' || local.weekday === 0;
}
