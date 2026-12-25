import {
  NOTIFICATION_GROUPS,
  type NotificationChannel,
  type NotificationGroup,
} from './notifications.constants';

// A candidate's notification preferences: email and push per group, and quiet hours.
// Missing rows mean "on" (email for the groups in EMAIL_OFF_BY_DEFAULT means "off"). The
// account group (safety messages) can't be turned off.

export interface GroupPreference {
  readonly group: NotificationGroup;
  readonly email: boolean;
  readonly push: boolean;
  readonly canChange: boolean;
}

export interface QuietHours {
  readonly start: string;
  readonly end: string;
}

export const LOCKED_GROUPS: ReadonlySet<NotificationGroup> = new Set(['account']);

/** Groups whose email is off until the person turns it on (everything else starts on). */
export const EMAIL_OFF_BY_DEFAULT: ReadonlySet<NotificationGroup> = new Set(['resources']);

/** Whether email is on for a group the person never changed. */
export function defaultEmail(group: NotificationGroup): boolean {
  return !EMAIL_OFF_BY_DEFAULT.has(group);
}

const HH_MM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isTime(value: string): boolean {
  return HH_MM.test(value);
}

/** Every group in order, from the saved rows (missing = on; account always on). */
export function resolveGroups(
  rows: readonly { group: string; email: boolean; push: boolean }[],
): GroupPreference[] {
  const saved = new Map(rows.map((row) => [row.group, row]));
  return NOTIFICATION_GROUPS.map((group) => {
    const locked = LOCKED_GROUPS.has(group);
    const row = saved.get(group);
    return {
      group,
      email: locked ? true : (row?.email ?? defaultEmail(group)),
      push: locked ? true : (row?.push ?? true),
      canChange: !locked,
    };
  });
}

/** Whether the person wants this channel for the group. In-app is always on. */
export function channelAllowed(
  groups: readonly GroupPreference[],
  group: NotificationGroup,
  channel: NotificationChannel,
): boolean {
  if (channel === 'inApp' || LOCKED_GROUPS.has(group)) return true;
  const preference = groups.find((item) => item.group === group);
  if (!preference) return true;
  return channel === 'email' ? preference.email : preference.push;
}

/** Quiet hours from the saved columns, or null when not set. */
export function quietHoursOf(
  row: { quietStart: string | null; quietEnd: string | null } | null,
): QuietHours | null {
  if (!row?.quietStart || !row.quietEnd) return null;
  if (!isTime(row.quietStart) || !isTime(row.quietEnd)) return null;
  return { start: row.quietStart, end: row.quietEnd };
}

const MINUTES_PER_DAY = 1440;

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

/** The wall-clock minute of the day in a time zone (UTC when the zone is unknown). */
export function localMinute(at: Date, timeZone: string | null): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timeZone ?? 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(at);
    const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? 0);
    const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? 0);
    return hour * 60 + minute;
  } catch {
    return at.getUTCHours() * 60 + at.getUTCMinutes();
  }
}

/**
 * How long a push must wait for quiet hours to end, in milliseconds (0 = send now).
 * Quiet hours may cross midnight ("22:00" to "07:00").
 */
export function quietHoursDelayMs(
  now: Date,
  quiet: QuietHours | null,
  timeZone: string | null,
): number {
  if (!quiet) return 0;
  const start = minutesOf(quiet.start);
  const end = minutesOf(quiet.end);
  if (start === end) return 0;
  const current = localMinute(now, timeZone);
  const inside =
    start < end ? current >= start && current < end : current >= start || current < end;
  if (!inside) return 0;
  const minutesLeft = (end - current + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return minutesLeft * 60_000 - now.getUTCSeconds() * 1000 - now.getUTCMilliseconds();
}
