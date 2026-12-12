import type { Route } from 'next';

import type { AvatarTone } from '@/features/app-shell/components/avatar';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

/**
 * Sample data for Sessions (design 17 "Sessions & bookings"). UI only: nothing here is sent
 * anywhere. "Today" is Thursday 26 November and times are in Europe/London (GMT+0).
 */

export const SESSIONS_TABS = ['upcoming', 'requests', 'history'] as const;
export type SessionsTab = (typeof SESSIONS_TABS)[number];

/** Design states reachable with ?preview= (loading, error, empty, the no-show check). */
export const SESSIONS_PREVIEWS = ['default', 'loading', 'error', 'empty', 'no-show'] as const;
export type SessionsPreview = (typeof SESSIONS_PREVIEWS)[number];

export const SESSIONS_ROUTES = {
  list: SHELL_ROUTES.sessions,
  newSession: `${SHELL_ROUTES.sessions}/new` as Route,
  detail: (id: string) => `${SHELL_ROUTES.sessions}/${id}` as Route,
} as const;

export const SAMPLE_ERROR_REFERENCE = '8SB4-17';

/** Requests answered after this many days lapse. */
export const REQUEST_EXPIRY_DAYS = 7;

/** A no-show can be marked this many minutes after the start. */
export const NO_SHOW_AFTER_MINUTES = 10;

/** "Practise now" invitations lapse after two minutes. */
export const PRACTISE_NOW_EXPIRY_MS = 2 * 60_000;

/** Session lengths offered in New session; anything else is "Custom" (as in onboarding). */
export const SESSION_LENGTHS = [30, 45, 60, 90] as const;
export const CUSTOM_LENGTH_MIN = 5;
export const CUSTOM_LENGTH_MAX = 180;

export type Person = {
  id: string;
  name: string;
  firstName: string;
  initials: string;
  tone: AvatarTone;
  profession: string;
  city: string;
  isSameTimezone: boolean;
  isOnline: boolean;
  isConnected: boolean;
};

export const PEOPLE: Readonly<Record<string, Person>> = {
  sarah: person('sarah', 'Sarah Kelly', 'SK', 'rose', 'Manchester', { isOnline: true }),
  rahul: person('rahul', 'Rahul Patel', 'RP', 'blue', 'London'),
  chidi: person('chidi', 'Chidi Okafor', 'CO', 'green', 'Leeds', { isOnline: true }),
  ben: person('ben', 'Ben Turner', 'BT', 'amber', 'Bristol'),
  tom: person('tom', 'Tom Walker', 'TW', 'blue', 'Bristol', { isOnline: true }),
  maya: person('maya', 'Maya Thompson', 'MT', 'rose', 'Glasgow'),
  joseph: person('joseph', 'Joseph Adeyemi', 'JA', 'amber', 'Cardiff'),
  ifeoma: person('ifeoma', 'Ifeoma Nwosu', 'IN', 'green', 'Birmingham', {
    isOnline: true,
    isConnected: false,
  }),
};

function person(
  id: string,
  name: string,
  initials: string,
  tone: AvatarTone,
  city: string,
  extra: Partial<Pick<Person, 'isOnline' | 'isConnected'>> = {},
): Person {
  return {
    id,
    name,
    firstName: name.split(' ')[0] ?? name,
    initials,
    tone,
    profession: 'Medical doctor',
    city,
    isSameTimezone: true,
    isOnline: extra.isOnline ?? false,
    isConnected: extra.isConnected ?? true,
  };
}

export function personOf(id: string): Person {
  const found = PEOPLE[id];
  if (!found) throw new Error(`Unknown person: ${id}`);
  return found;
}

export type Visibility = 'private' | 'group' | 'open';

/**
 * How many people a session holds, you included. Private sessions take 2 to 10;
 * My group and Open sessions take 2 to 50.
 */
export const SESSION_MIN_PEOPLE = 2;
export const SESSION_MAX_PEOPLE: Readonly<Record<Visibility, number>> = {
  private: 10,
  group: 50,
  open: 50,
};

/** The most people you can invite yourself: the session's limit, less you. */
export function maxInviteesFor(visibility: Visibility): number {
  return SESSION_MAX_PEOPLE[visibility] - 1;
}

/** Where a session sits in Upcoming. */
export type UpcomingGroup = 'today' | 'thisWeek' | 'nextWeek' | 'later';

export type UpcomingStatus = 'confirmed' | 'proposed' | 'rescheduled';

/** One step of the status timeline: done steps are green, later ones grey. */
export type TimelineStep =
  | { kind: 'proposed'; by: 'you' | 'partner'; at: string }
  | { kind: 'confirmed'; by: 'you' | 'partner'; at: string }
  | { kind: 'newTimeProposed'; at: string }
  | { kind: 'partnerAnswers' }
  | { kind: 'inProgress'; startsAt: string }
  | { kind: 'completed' };

export type UpcomingSession = {
  id: string;
  title: string;
  subject: string;
  exam: string;
  partnerId: string;
  status: UpcomingStatus;
  group: UpcomingGroup;
  /** Calendar tile: "Thu" over "26". */
  weekday: string;
  dayOfMonth: number;
  /** "Thu 26 Nov" and "19:00", "20:00". */
  date: string;
  start: string;
  end: string;
  minutes: number;
  isToday: boolean;
  visibility: Visibility;
  /** Proposed by you: when the partner's answer is due. */
  expires?: string;
  /** Rescheduled: the new time waiting for the partner. */
  proposedTime?: { date: string; start: string };
  /** Join opens 10 minutes before the start. */
  joinOpensAt: string;
  timeline: readonly TimelineStep[];
};

export const UPCOMING_SESSIONS: readonly UpcomingSession[] = [
  {
    id: 'pharmacology-practice',
    title: 'Pharmacology practice',
    subject: 'Pharmacology',
    exam: 'Final FRCA',
    partnerId: 'sarah',
    status: 'confirmed',
    group: 'today',
    weekday: 'Thu',
    dayOfMonth: 26,
    date: 'Thu 26 Nov',
    start: '19:00',
    end: '20:00',
    minutes: 60,
    isToday: true,
    visibility: 'private',
    joinOpensAt: '18:50',
    timeline: [
      { kind: 'proposed', by: 'partner', at: 'Wed 25 Nov, 20:22' },
      { kind: 'confirmed', by: 'you', at: 'Wed 25 Nov, 20:25' },
      { kind: 'inProgress', startsAt: 'today at 19:00' },
      { kind: 'completed' },
    ],
  },
  {
    id: 'physics-clinical-measurement',
    title: 'Physics & clinical measurement',
    subject: 'Physics & clinical measurement',
    exam: 'Final FRCA',
    partnerId: 'rahul',
    status: 'proposed',
    group: 'thisWeek',
    weekday: 'Sat',
    dayOfMonth: 28,
    date: 'Sat 28 Nov',
    start: '10:00',
    end: '11:00',
    minutes: 60,
    isToday: false,
    visibility: 'private',
    expires: 'Wed 2 Dec',
    joinOpensAt: '09:50',
    timeline: [
      { kind: 'proposed', by: 'you', at: 'Wed 25 Nov, 18:40' },
      { kind: 'partnerAnswers' },
      { kind: 'inProgress', startsAt: 'Sat 28 Nov at 10:00' },
      { kind: 'completed' },
    ],
  },
  {
    id: 'exam-practice',
    title: 'Exam practice',
    subject: 'Exam practice',
    exam: 'Final FRCA',
    partnerId: 'chidi',
    status: 'confirmed',
    group: 'nextWeek',
    weekday: 'Tue',
    dayOfMonth: 1,
    date: 'Tue 1 Dec',
    start: '19:00',
    end: '20:00',
    minutes: 60,
    isToday: false,
    visibility: 'private',
    joinOpensAt: '18:50',
    timeline: [
      { kind: 'proposed', by: 'partner', at: 'Fri 20 Nov, 20:14' },
      { kind: 'confirmed', by: 'you', at: 'Fri 20 Nov, 20:30' },
      { kind: 'inProgress', startsAt: 'Tue 1 Dec at 19:00' },
      { kind: 'completed' },
    ],
  },
];

/** Free times shared with a partner, offered when rescheduling or suggesting a time. */
export type TimeSlot = { id: string; date: string; start: string; end: string };

export const SHARED_FREE_TIMES: readonly TimeSlot[] = [
  { id: 'thu-3-dec', date: 'Thu 3 Dec', start: '19:00', end: '20:00' },
  { id: 'sat-5-dec', date: 'Sat 5 Dec', start: '10:00', end: '11:00' },
  { id: 'tue-8-dec', date: 'Tue 8 Dec', start: '19:00', end: '20:00' },
  { id: 'thu-10-dec', date: 'Thu 10 Dec', start: '19:00', end: '20:00' },
];

/** A request someone sent you, waiting for your answer. */
export type IncomingRequest = {
  id: string;
  partnerId: string;
  subject: string;
  exam: string;
  weekday: string;
  dayOfMonth: number;
  date: string;
  start: string;
  end: string;
  minutes: number;
  /** Why it suits you, from your availability: "Fits your Monday 18:00–22:00". */
  fit: string;
  sent: string;
  expires: string;
  /** Set once you've suggested another time. */
  suggested?: TimeSlot;
};

export const INCOMING_REQUESTS: readonly IncomingRequest[] = [
  {
    id: 'maya-physiology',
    partnerId: 'maya',
    subject: 'Physiology',
    exam: 'Final FRCA',
    weekday: 'Sun',
    dayOfMonth: 29,
    date: 'Sun 29 Nov',
    start: '14:00',
    end: '15:00',
    minutes: 60,
    fit: 'your extra time on Sun 29 Nov',
    sent: 'Wed 25 Nov',
    expires: 'Wed 2 Dec',
  },
  {
    id: 'joseph-clinical-anaesthesia',
    partnerId: 'joseph',
    subject: 'Clinical anaesthesia',
    exam: 'Final FRCA',
    weekday: 'Mon',
    dayOfMonth: 30,
    date: 'Mon 30 Nov',
    start: '20:00',
    end: '21:00',
    minutes: 60,
    fit: 'your Monday 18:00–22:00',
    sent: 'Tue 24 Nov',
    expires: 'Tue 1 Dec',
  },
];

export type HistoryOutcome = 'completed' | 'cancelled' | 'noShow' | 'declined';

export type PastSession = {
  id: string;
  date: string;
  start: string;
  subject: string;
  partnerId: string;
  /** Minutes practised; null when the session didn't happen. */
  minutes: number | null;
  outcome: HistoryOutcome;
  /** Cancelled or declined: who did it. */
  by?: 'you' | 'partner';
};

export function parseSessionsTab(value: string | string[] | undefined): SessionsTab {
  const tab = Array.isArray(value) ? value[0] : value;
  return SESSIONS_TABS.find((entry) => entry === tab) ?? 'upcoming';
}

export function parseSessionsPreview(value: string | string[] | undefined): SessionsPreview {
  const preview = Array.isArray(value) ? value[0] : value;
  return SESSIONS_PREVIEWS.find((entry) => entry === preview) ?? 'default';
}

/** "Confirmed", "Proposed · waiting for Rahul": the session's badge tone. */
export function statusTone(status: UpcomingStatus): 'success' | 'brand' | 'warning' {
  if (status === 'confirmed') return 'success';
  if (status === 'rescheduled') return 'warning';
  return 'brand';
}

const WEEKDAYS: Readonly<Record<string, string>> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
  Sun: 'Sunday',
};

/** "Tue" → "Tuesday", for "Tuesday stays booked until Chidi accepts". */
export function longWeekday(short: string): string {
  return WEEKDAYS[short] ?? short;
}
