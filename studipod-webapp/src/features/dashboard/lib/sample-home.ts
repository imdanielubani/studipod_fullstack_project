import { shortDate } from '@/features/calendar/lib/calendar-dates';
import type { UpcomingSession } from '@/features/sessions/lib/sample-sessions';
import { isoOfLabel } from '@/features/sessions/lib/session-dates';

import type { HomeSummary } from '../api/contract';
import type { HomeGroup, HomePartner } from './home-view';

/**
 * Home's built-in sample: what development and tests without an API show, and what the
 * `?preview=` states show. With an API, Home reads the real data instead (see
 * `docs/features/home-dashboard.md`). Times are worked out on the device, so they always
 * read in the viewer's timezone.
 */
export const SAMPLE_EXAM = { name: 'Final FRCA', date: '2027-09-15' } as const;

export type HomeTileId = 'sessions' | 'practice' | 'unread' | 'upcoming';

/** This week in the sample: sessions booked, minutes practised, conversations unread. */
export const SAMPLE_WEEK = { sessions: 3, practiceMinutes: 60, unreadConversations: 2 } as const;

/** The booking rules' default: Join opens this many minutes before the start. */
export const JOIN_OPENS_BEFORE_MIN = 10;

const SAMPLE_REASONS = {
  in: {
    reasons: [
      'Same exam: Final FRCA',
      'Free Tue & Thu evenings, like you',
      'Strong in Physics, your weak area',
    ],
    reasonsShort: ['Same exam: Final FRCA', 'Free Tue & Thu evenings', 'Not weak in Physics'],
  },
  tw: {
    reasons: ['Same exam: Final FRCA', 'Free weekend mornings', 'Same subject: Pharmacology'],
  },
  hl: { reasons: ['Same exam: Final FRCA', 'Same profession', 'Prefers 60-minute sessions'] },
} as const;

const samplePartner = (
  id: keyof typeof SAMPLE_REASONS,
  person: Pick<HomePartner, 'name' | 'firstName' | 'initials' | 'tone' | 'city' | 'match'>,
): HomePartner => ({
  ...person,
  ...SAMPLE_REASONS[id],
  id,
  photoUrl: null,
  profession: 'Medical doctor',
  examId: 'gb-final-frca',
  examName: SAMPLE_EXAM.name,
  isRequested: false,
});

export const SAMPLE_PARTNERS: readonly HomePartner[] = [
  samplePartner('in', {
    name: 'Ifeoma Nwosu',
    firstName: 'Ifeoma',
    initials: 'IN',
    tone: 'green',
    city: 'Birmingham',
    match: 93,
  }),
  samplePartner('tw', {
    name: 'Tom Walker',
    firstName: 'Tom',
    initials: 'TW',
    tone: 'brand',
    city: 'Bristol',
    match: 90,
  }),
  samplePartner('hl', {
    name: 'Hannah Lewis',
    firstName: 'Hannah',
    initials: 'HL',
    tone: 'rose',
    city: 'Glasgow',
    match: 87,
  }),
];

const group = (id: string, name: string, initials: string, members: number): HomeGroup => ({
  id,
  name,
  initials,
  members,
  isFull: false,
});

const GROUPS: readonly HomeGroup[] = [
  group('we', 'Final FRCA Oral: weekday evenings', 'WE', 24),
  group('pc', 'Physics & clinical measurement', 'PC', 41),
  group('ls', 'London exam practice', 'LS', 12),
  group('pn', 'Pharmacology nightly', 'PN', 33),
  group('ca', 'Clinical anaesthesia cases', 'CA', 18),
  group('wa', 'Weekend accelerators', 'WA', 8),
];

/** Suggested groups on a busy Home; more for a new candidate with nothing else to show. */
export const HOME_GROUPS_SHOWN = 4;
export const NEW_CANDIDATE_GROUPS_SHOWN = 6;

/**
 * Four suggestions on a busy Home; six for a new candidate with nothing else to show; none
 * when there are no groups for the exam yet (the `empty` preview).
 */
export function sampleGroups(preview: HomePreview): readonly HomeGroup[] {
  if (preview === 'empty') return [];
  return isNewCandidatePreview(preview) ? GROUPS : GROUPS.slice(0, HOME_GROUPS_SHOWN);
}

/** Partner suggestions; none yet in the `empty` preview. */
export function samplePartners(preview: HomePreview): readonly HomePartner[] {
  return preview === 'empty' ? [] : SAMPLE_PARTNERS;
}

export const SAMPLE_PROFILE: HomeSummary['profile'] = { completion: 90, missing: ['photo'] };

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
