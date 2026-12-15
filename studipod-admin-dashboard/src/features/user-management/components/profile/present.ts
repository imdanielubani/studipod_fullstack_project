import { format, isSameMonth, isToday, parseISO } from 'date-fns';

import type { BadgeTone } from '@/components/ui/badge';

import type { UserProfile } from '../../api/contract';
import { formatDayMonth, formatTime, plural } from '../../lib/format';

/** Shown where the candidate didn't give a value. */
export const NOT_GIVEN = 'Not given';
/** Shown where there is no value at all (for example no renewal date). */
export const NO_VALUE = 'None';

const SLOT_LABELS: Record<string, string> = {
  morning: 'Mornings',
  afternoon: 'Afternoons',
  evening: 'Evenings',
};

const SIGN_IN_LABELS: Record<UserProfile['account']['signIn'][number], string> = {
  password: 'Email and password',
  google: 'Google',
  apple: 'Apple',
};

const TOPIC_LABELS: Record<string, string> = {
  video: 'Video',
  sessions: 'Sessions',
  partners: 'Study partners',
  billing: 'Billing',
  account: 'Account',
  messages: 'Messages',
  exams: 'Exams',
  other: 'Other',
};

const TICKET_STATUSES: Record<string, { label: string; tone: BadgeTone }> = {
  open: { label: 'Open', tone: 'info' },
  'awaiting-candidate': { label: 'Waiting for them', tone: 'warning' },
  resolved: { label: 'Resolved', tone: 'success' },
  closed: { label: 'Closed', tone: 'neutral' },
};

/** "Lagos (GMT+1)" for Africa/Lagos. */
/** Partner level as the candidate chose it, about them (they/them). */
export const PARTNER_LEVEL_LABELS: Record<
  NonNullable<UserProfile['about']['partnerLevel']>,
  string
> = {
  similar: 'A similar level to them',
  any: 'Anyone preparing for their exam',
};

/** "60 minutes", "1 minute", or "Not given". */
export function formatSessionLength(minutes: number | null): string {
  if (minutes === null) return NOT_GIVEN;
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}

export function formatTimeZone(zone: string | null, at = new Date()): string {
  if (!zone) return NOT_GIVEN;
  const city = (zone.split('/').pop() ?? zone).replace(/_/g, ' ');
  try {
    const offset = new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeZoneName: 'shortOffset' })
      .formatToParts(at)
      .find((part) => part.type === 'timeZoneName')?.value;
    // Some runtimes write UTC as "GMT+0"; the design shows "GMT".
    return offset ? `${city} (${offset.replace(/^GMT[+-]0$/, 'GMT')})` : city;
  } catch {
    return city;
  }
}

/** "Mornings, Evenings". */
export function formatStudyTimes(slots: ReadonlyArray<string>): string {
  if (slots.length === 0) return NOT_GIVEN;
  return slots.map((slot) => SLOT_LABELS[slot] ?? slot).join(', ');
}

/** "Email and password", "Google", "Email and password, Google". */
export function formatSignIn(methods: UserProfile['account']['signIn']): string {
  if (methods.length === 0) return NO_VALUE;
  return methods.map((method) => SIGN_IN_LABELS[method]).join(', ');
}

/** "None", "1 device", "3 devices". */
export const formatOpenSessions = (count: number) =>
  count === 0 ? 'None' : plural(count, 'device');

/** "usr_2f81c0aa · candidate since August 2025" (or "· joined today"). */
export function headerDescription(profile: Pick<UserProfile, 'reference' | 'joinedAt'>): string {
  const joined = parseISO(profile.joinedAt);
  return isToday(joined)
    ? `${profile.reference} · joined today`
    : `${profile.reference} · candidate since ${format(joined, 'MMMM yyyy')}`;
}

/** "Jan 2027" for "2027-01". */
export function formatExamMonth(month: string | null): string {
  if (!month) return NO_VALUE;
  const date = parseISO(`${month}-01`);
  return Number.isNaN(date.getTime()) ? month : format(date, 'MMM yyyy');
}

/**
 * Exam days: "9 May 2026", "16–17 Jan 2027" (next to each other), "16, 20 Jan 2027"
 * (same month) or "30 Jan – 2 Feb 2027".
 */
export function formatExamDays(days: ReadonlyArray<string>): string {
  const dates = [...days].sort().map((day) => parseISO(day));
  const first = dates[0];
  const last = dates.at(-1);
  if (!first || !last) return NO_VALUE;
  if (dates.length === 1) return format(first, 'd MMM yyyy');
  if (!isSameMonth(first, last)) return `${format(first, 'd MMM')} – ${format(last, 'd MMM yyyy')}`;
  const numbers = dates.map((date) => date.getDate());
  const isRun = numbers.every((n, index) => index === 0 || n === (numbers[index - 1] ?? 0) + 1);
  const list = isRun ? `${numbers[0]}–${numbers.at(-1)}` : numbers.join(', ');
  return `${list} ${format(last, 'MMM yyyy')}`;
}

export const topicLabel = (topic: string) => TOPIC_LABELS[topic] ?? topic;
export const ticketStatus = (status: string) =>
  TICKET_STATUSES[status] ?? { label: status, tone: 'neutral' as BadgeTone };

/** "today at 09:28" or "on 8 November". */
function when(iso: string): string {
  return isToday(parseISO(iso)) ? `today at ${formatTime(iso)}` : `on ${formatDayMonth(iso)}`;
}

/** Joins the reason and its details into one sentence ("Scam or fraud, RPT-2057."). */
function reasonSentence(reason: string | null, details: string | null): string {
  const parts = [reason, details?.trim().replace(/\.+$/, '')].filter(Boolean);
  return parts.length > 0 ? `${parts.join(', ')}. ` : '';
}

/** The red banner above a suspended or blocked profile. */
export function restrictionBanner(restriction: NonNullable<UserProfile['restriction']>): {
  title: string;
  description: string;
} {
  const reason = reasonSentence(restriction.reason, restriction.details);
  if (restriction.kind === 'blocked') {
    const at = restriction.at ? ` ${when(restriction.at)}` : '';
    const by = restriction.by ? ` by ${restriction.by}` : '';
    return {
      title: `Blocked${at}${by}`,
      description: `${reason}They can’t sign in or make a new account with this email.`,
    };
  }
  return {
    title: `Suspended automatically${restriction.at ? ` ${when(restriction.at)}` : ''}`,
    description: `${reason}Until reactivated.`,
  };
}
