import type { AvatarTone } from '@/features/app-shell/components/avatar';
import type { ShellIconName } from '@/features/app-shell/components/shell-icon';
import { shortDate } from '@/features/calendar/lib/calendar-dates';
import type { UpcomingSession } from '@/features/sessions/lib/sample-sessions';
import { isoOfLabel } from '@/features/sessions/lib/session-dates';

/**
 * Home content until the dashboard has its data. Everything here is sample data from the
 * design; nothing comes from an API. Times are worked out on the device, so they always
 * read in the viewer's timezone.
 */
export const SAMPLE_EXAM = { name: 'Final FRCA', date: '2027-09-15' } as const;

/** Weekly session goal (set by the candidate; 4 in the design). */
export const SAMPLE_WEEKLY_GOAL = 4;

export type HomeTile = {
  id: 'sessions' | 'practice' | 'unread' | 'upcoming';
  icon: ShellIconName;
  value: number;
};

export const SAMPLE_TILES: readonly HomeTile[] = [
  { id: 'sessions', icon: 'video', value: 3 },
  { id: 'practice', icon: 'clock', value: 1 },
  { id: 'unread', icon: 'message', value: 3 },
  { id: 'upcoming', icon: 'calendar', value: 3 },
];

export const SAMPLE_UNREAD_CONVERSATIONS = 2;

export type SamplePerson = { name: string; initials: string; tone: AvatarTone };

/** "Join" opens this long before the start. */
/** The booking rules' default: Join opens this many minutes before the start. */
export const JOIN_OPENS_BEFORE_MIN = 10;

export type SamplePartner = SamplePerson & {
  id: string;
  firstName: string;
  profession: string;
  city: string;
  exam: string;
  match: number;
  reasons: readonly string[];
  /** Shorter reasons for the narrow phone cards. */
  reasonsShort: readonly string[];
};

export const SAMPLE_PARTNERS: readonly SamplePartner[] = [
  {
    id: 'in',
    name: 'Ifeoma Nwosu',
    firstName: 'Ifeoma',
    initials: 'IN',
    tone: 'green',
    profession: 'Medical doctor',
    city: 'Birmingham',
    exam: 'Final FRCA',
    match: 93,
    reasons: [
      'Same exam: Final FRCA',
      'Free Tue & Thu evenings, like you',
      'Strong in Physics, your weak area',
    ],
    reasonsShort: ['Same exam: Final FRCA', 'Free Tue & Thu evenings', 'Not weak in Physics'],
  },
  {
    id: 'tw',
    name: 'Tom Walker',
    firstName: 'Tom',
    initials: 'TW',
    tone: 'brand',
    profession: 'Medical doctor',
    city: 'Bristol',
    exam: 'Final FRCA',
    match: 90,
    reasons: ['Same exam: Final FRCA', 'Free weekend mornings', 'Same subject: Pharmacology'],
    reasonsShort: ['Same exam: Final FRCA', 'Free weekend mornings', 'Same subject: Pharmacology'],
  },
  {
    id: 'hl',
    name: 'Hannah Lewis',
    firstName: 'Hannah',
    initials: 'HL',
    tone: 'rose',
    profession: 'Medical doctor',
    city: 'Glasgow',
    exam: 'Final FRCA',
    match: 87,
    reasons: ['Same exam: Final FRCA', 'Same profession', 'Prefers 60-minute sessions'],
    reasonsShort: ['Same exam: Final FRCA', 'Same profession', 'Prefers 60-minute sessions'],
  },
];

export type SampleGroup = {
  id: string;
  name: string;
  initials: string;
  tone: AvatarTone | 'rose-dark' | 'blue-dark';
  members: number;
  /** Open groups are joined straight away; private ones take a request. */
  access: 'open' | 'request';
};

const GROUPS: readonly SampleGroup[] = [
  {
    id: 'we',
    name: 'Final FRCA Oral: weekday evenings',
    initials: 'WE',
    tone: 'blue',
    members: 24,
    access: 'open',
  },
  {
    id: 'pc',
    name: 'Physics & clinical measurement',
    initials: 'PC',
    tone: 'amber',
    members: 41,
    access: 'open',
  },
  {
    id: 'ls',
    name: 'London exam practice',
    initials: 'LS',
    tone: 'rose-dark',
    members: 12,
    access: 'request',
  },
  {
    id: 'pn',
    name: 'Pharmacology nightly',
    initials: 'PN',
    tone: 'green',
    members: 33,
    access: 'open',
  },
  {
    id: 'ca',
    name: 'Clinical anaesthesia cases',
    initials: 'CA',
    tone: 'blue-dark',
    members: 18,
    access: 'open',
  },
  {
    id: 'wa',
    name: 'Weekend accelerators',
    initials: 'WA',
    tone: 'rose',
    members: 8,
    access: 'request',
  },
];

/**
 * Four suggestions on a busy Home; six for a new candidate with nothing else to show; none
 * when there are no groups for the exam yet (the `empty` preview).
 */
export function sampleGroups(preview: HomePreview): readonly SampleGroup[] {
  if (preview === 'empty') return [];
  return isNewCandidatePreview(preview) ? GROUPS : GROUPS.slice(0, 4);
}

/** Partner suggestions; none yet in the `empty` preview. */
export function samplePartners(preview: HomePreview): readonly SamplePartner[] {
  return preview === 'empty' ? [] : SAMPLE_PARTNERS;
}

export const SAMPLE_PROFILE_COMPLETION = 90;

/**
 * Which Home to show. Only `default` is real once data exists; the others let the states
 * from the design be reviewed with `?preview=` while Home runs on sample data.
 */
export const HOME_PREVIEWS = [
  'default',
  'soon',
  'new',
  'empty',
  'intro',
  'tour',
  'error',
  'loading',
] as const;
export type HomePreview = (typeof HOME_PREVIEWS)[number];

/**
 * A candidate who has just finished onboarding: nothing booked or practised yet. `empty` is
 * the same candidate when there are no partner suggestions or study groups for the exam yet;
 * `intro` is the new candidate on their first visit, with the welcome popup and tour.
 * (`tour` replays that intro over the usual Home: Help › "Take the tour again".)
 */
/** The welcome popup and tour show whatever the account has seen, and nothing is saved. */
export function isIntroPreview(preview: HomePreview): boolean {
  return preview === 'intro' || preview === 'tour';
}

export function isNewCandidatePreview(preview: HomePreview): boolean {
  return preview === 'new' || preview === 'empty' || preview === 'intro';
}

export function parseHomePreview(value: unknown): HomePreview {
  return HOME_PREVIEWS.find((preview) => preview === value) ?? 'default';
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/** Whole days from the viewer's today until an ISO date (never negative). */
export function daysUntil(isoDate: string, now: Date): number {
  const target = Date.parse(`${isoDate}T00:00:00`);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.max(Math.round((target - today) / DAY_MS), 0);
}

export type DayPart = 'morning' | 'afternoon' | 'evening';

export function dayPart(hour: number): DayPart {
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

export type SessionTiming = {
  start: Date;
  end: Date;
  /** `later`: after tomorrow; `date` then says which day ("Thu 17 Dec"). */
  day: 'today' | 'tomorrow' | 'later';
  date: string;
  /** `waiting`: Join is locked until it opens; `open`: Join now (from 10 min before). */
  join: 'waiting' | 'open';
  /** Minutes until the start, 0 once it has started. */
  minutesToStart: number;
};

export type NextSession = { session: UpcomingSession; timing: SessionTiming };

/** Booked sessions: Confirmed, or Rescheduled while the new time waits for an answer. */
function isBooked(session: UpcomingSession): boolean {
  return session.status === 'confirmed' || session.status === 'rescheduled';
}

function startOf(session: UpcomingSession, now: Date): Date | null {
  const todayIso = isoOf(now);
  const date = isoOfLabel(session.date, todayIso);
  if (!date) return null;
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const [hours = 0, minutes = 0] = session.start.split(':').map(Number);
  return new Date(year, month - 1, day, hours, minutes);
}

function isoOf(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * The next booked session in Sessions that hasn't ended, and when it runs relative to `now`.
 * The `soon` preview starts it 8 minutes from now so Join is open.
 * Join opens `joinOpensMinutes` before the start (from the booking rules).
 */
export function nextSession(
  upcoming: readonly UpcomingSession[],
  now: Date,
  preview: HomePreview,
  joinOpensMinutes: number = JOIN_OPENS_BEFORE_MIN,
): NextSession | null {
  const candidates = upcoming.flatMap((session) => {
    const start = startOf(session, now);
    if (!start || !isBooked(session)) return [];
    const end = new Date(start.getTime() + session.minutes * MINUTE_MS);
    return end.getTime() > now.getTime() ? [{ session, start }] : [];
  });
  candidates.sort((a, b) => a.start.getTime() - b.start.getTime());
  const [first] = candidates;
  if (!first) return null;
  let { start } = first;
  if (preview === 'soon') {
    start = new Date(Math.ceil(now.getTime() / MINUTE_MS) * MINUTE_MS + 8 * MINUTE_MS);
  }
  const end = new Date(start.getTime() + first.session.minutes * MINUTE_MS);
  const days = daysUntil(isoOf(start), now);
  const msToStart = start.getTime() - now.getTime();
  return {
    session: first.session,
    timing: {
      start,
      end,
      day: days === 0 ? 'today' : days === 1 ? 'tomorrow' : 'later',
      date: shortDate(isoOf(start)),
      join: msToStart <= joinOpensMinutes * MINUTE_MS ? 'open' : 'waiting',
      minutesToStart: Math.max(Math.ceil(msToStart / MINUTE_MS), 0),
    },
  };
}
