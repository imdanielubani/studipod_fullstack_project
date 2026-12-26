import type { Route } from 'next';

import type { AvatarTone } from '@/features/app-shell/components/avatar';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

/**
 * What the Sessions screens show (design 17 "Sessions & bookings"): the shapes the API's
 * sessions are mapped to (see session-mapper), the routes and small helpers.
 */

export const SESSIONS_TABS = ['upcoming', 'requests', 'history'] as const;
export type SessionsTab = (typeof SESSIONS_TABS)[number];

export const SESSIONS_ROUTES = {
  list: SHELL_ROUTES.sessions,
  newSession: `${SHELL_ROUTES.sessions}/new` as Route,
  detail: (id: string) => `${SHELL_ROUTES.sessions}/${id}` as Route,
  feedback: (id: string) => `${SHELL_ROUTES.sessions}/${encodeURIComponent(id)}/feedback` as Route,
} as const;

/*
 * The booking rules (request expiry, lengths, people limits, the late-cancellation window and
 * so on) come from the API with the sessions; see DEFAULT_BOOKING_RULES in ../api/contract and
 * useBookingRules in ./sessions-store.
 */

export type Person = {
  id: string;
  name: string;
  firstName: string;
  initials: string;
  tone: AvatarTone;
  /** Their profile photo (API people); the initials show without one. */
  photoUrl?: string | null;
  profession: string;
  city: string;
  isSameTimezone: boolean;
  isOnline: boolean;
  isConnected: boolean;
};

/** People met through the API (partners, people in sessions), by id. */
const registered = new Map<string, Person>();

/** Remembers people from the API so every screen can show them by id. */
export function registerPeople(people: readonly Person[]): void {
  for (const entry of people) registered.set(entry.id, entry);
}

/** Whether a person is known from the API. */
export function hasPerson(id: string): boolean {
  return registered.has(id);
}

export function personOf(id: string): Person {
  const found = registered.get(id);
  if (!found) throw new Error(`Unknown person: ${id}`);
  return found;
}

export type Visibility = 'private' | 'group' | 'open';

/** How many people a session holds, you included: at least 2 (the most is a booking rule). */
export const SESSION_MIN_PEOPLE = 2;

/** The most people you can invite yourself: the session's limit, less you. */
export function maxInviteesFor(
  visibility: Visibility,
  maxPeople: Readonly<Record<Visibility, number>>,
): number {
  return maxPeople[visibility] - 1;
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
  /** "Thu 26 Nov" and "19:00", "20:00" (24-hour values; screens show "7:00 PM"). */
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
  /** Join opens a few minutes before the start (a booking rule). */
  joinOpensAt: string;
  timeline: readonly TimelineStep[];
  /** Sessions from the API: the exact times and who's in it. */
  live?: LiveTimes;
};

/** What a session from the API adds: exact times, and everyone else in it. */
export type LiveTimes = {
  startsAt: string;
  endsAt: string;
  /** From when you can mark a no-show. */
  canMarkNoShowAt: string;
  phase: 'upcoming' | 'inProgress' | 'past';
  isInstant: boolean;
  participantIds: readonly string[];
};

/** Free times shared with a partner, offered when rescheduling or suggesting a time. */
export type TimeSlot = {
  id: string;
  date: string;
  start: string;
  end: string;
  /** Free times from the API: the exact start. */
  startsAt?: string;
};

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
  /** Why it suits you, from your availability: "Fits your Monday 6:00 PM–10:00 PM". */
  fit: string;
  sent: string;
  expires: string;
  /** Set once you've suggested another time. */
  suggested?: TimeSlot;
  /** A new time for a session that's already booked (the old time stays until you accept). */
  replaces?: { date: string; start: string };
};

/** `expired`: nobody answered the request in time. */
export type HistoryOutcome = 'completed' | 'cancelled' | 'noShow' | 'declined' | 'expired';

/** A no-show marked against you: `none` until you dispute it. */
export type DisputeState = 'none' | 'open' | 'upheld' | 'reversed';

export type PastSession = {
  id: string;
  date: string;
  start: string;
  subject: string;
  partnerId: string;
  /** Minutes practised; null when the session didn't happen. */
  minutes: number | null;
  outcome: HistoryOutcome;
  /** Cancelled or declined: who did it. No-show: who didn't come. Expired: who didn't answer. */
  by?: 'you' | 'partner';
  /** A no-show marked against you: whether you've disputed it, and how it went. */
  dispute?: DisputeState;
  /** You can still dispute this no-show. */
  canDispute?: boolean;
  /** Your feedback on a completed session; left out when feedback doesn't apply. */
  feedback?: PastFeedback;
};

/** "Rate" while feedback is open (until `closesAt`, a label such as "Mon 30 Nov"), then the rating. */
export type PastFeedback = {
  status: 'open' | 'given' | 'closed';
  closesAt: string;
  rating: number | null;
};

export function parseSessionsTab(value: string | string[] | undefined): SessionsTab {
  const tab = Array.isArray(value) ? value[0] : value;
  return SESSIONS_TABS.find((entry) => entry === tab) ?? 'upcoming';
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
