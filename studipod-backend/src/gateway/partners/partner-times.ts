import { SLOT_WINDOWS } from '../onboarding/onboarding.constants';
import type { CandidateAnswers } from '../../modules/matching/matching-pool.service';
import { zonedInstant } from '../../modules/matching/timezones';
import { invalidField } from './partners.errors';

// Study times on Find partners: someone's availability on their profile, and the times a
// sender suggests with a connection request. Both come from the `exam-days` answer
// (onboarding "When are you available to study?" and the Availability page): dates, each
// with a part of the day and a time inside it, in the person's own time zone.

export type DaySlot = keyof typeof SLOT_WINDOWS;
export const DAY_SLOTS = Object.keys(SLOT_WINDOWS) as DaySlot[];

/** Most times a request may suggest. */
export const MAX_SUGGESTED_TIMES = 3;
/** Most of their own times the Connect popup offers to pick from. */
export const MAX_SUGGESTABLE_TIMES = 30;
/** Most upcoming study times a profile lists. */
export const MAX_PROFILE_WINDOWS = 60;

/** One study time as stored: their date and wall-clock times. */
export interface StudyTime {
  readonly date: string;
  readonly slot: DaySlot;
  readonly start: string;
  readonly end: string;
}

/** A study time with the real moments it starts and ends (null without a time zone). */
export interface TimeWindowView extends StudyTime {
  readonly startsAt: string | null;
  readonly endsAt: string | null;
}

/** A time someone could study together: `bothFree` when the other person is free then too. */
export interface SuggestedTimeView extends TimeWindowView {
  readonly bothFree: boolean;
}

/** Someone's upcoming study times on their profile, or nothing when they keep them private. */
export interface AvailabilityView {
  /** False when they turned off "When you're usually free" (Settings › Privacy). */
  readonly visible: boolean;
  /** Their IANA time zone (the times are theirs); null when hidden or not given. */
  readonly timezone: string | null;
  readonly windows: readonly TimeWindowView[];
}

/** A suggested time as kept on the request, with the sender's time zone at sending. */
export interface StoredSuggestedTime extends StudyTime {
  readonly timezone: string | null;
}

export interface SuggestableTimesView {
  /** The sender's time zone; null when they haven't given one. */
  readonly timezone: string | null;
  readonly items: readonly SuggestedTimeView[];
}

type ExamDayAnswer = { date: string; slot: DaySlot; start?: string; end?: string };

const isSlot = (value: unknown): value is DaySlot =>
  typeof value === 'string' && Object.hasOwn(SLOT_WINDOWS, value);

/** Their study days, with the part of the day's own hours when an old answer has no times. */
function studyTimesOf(answers: CandidateAnswers): StudyTime[] {
  const days = (answers['exam-days']?.days ?? []) as readonly ExamDayAnswer[];
  return days
    .filter((day) => isSlot(day.slot))
    .map((day) => ({
      date: day.date,
      slot: day.slot,
      start: day.start ?? SLOT_WINDOWS[day.slot].start,
      end: day.end ?? SLOT_WINDOWS[day.slot].end,
    }));
}

const keyOf = (time: StudyTime): string => `${time.date}|${time.slot}|${time.start}|${time.end}`;

export function windowOf(time: StudyTime, timezone: string | null): TimeWindowView {
  const startsAt = timezone ? zonedInstant(time.date, time.start, timezone) : null;
  const endsAt = timezone ? zonedInstant(time.date, time.end, timezone) : null;
  return {
    date: time.date,
    slot: time.slot,
    start: time.start,
    end: time.end,
    startsAt: startsAt?.toISOString() ?? null,
    endsAt: endsAt?.toISOString() ?? null,
  };
}

/** Today's date in a time zone ("2026-12-17"), UTC without one. */
function todayIn(timezone: string | null, now: Date): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone ?? 'UTC' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/** Still ahead: not ended yet, or (without a time zone) today or later in UTC. */
function isAhead(window: TimeWindowView, timezone: string | null, now: Date): boolean {
  if (window.endsAt) return Date.parse(window.endsAt) > now.getTime();
  return window.date >= todayIn(timezone, now);
}

const byTime = (a: TimeWindowView, b: TimeWindowView): number =>
  (a.startsAt ?? a.date).localeCompare(b.startsAt ?? b.date) ||
  a.date.localeCompare(b.date) ||
  a.start.localeCompare(b.start);

/** Someone's study times still ahead, soonest first, whatever their privacy choice. */
export function upcomingWindows(answers: CandidateAnswers, now: Date): TimeWindowView[] {
  const timezone = answers.location?.timezone ?? null;
  return studyTimesOf(answers)
    .map((time) => windowOf(time, timezone))
    .filter((window) => isAhead(window, timezone, now))
    .sort(byTime);
}

/** Whether they let others see when they're free (absent in older answers: yes). */
export function showsAvailability(answers: CandidateAnswers): boolean {
  return answers.visibility?.showAvailability !== false;
}

/** Their availability on the profile popup, as their privacy choice allows. */
export function availabilityOf(answers: CandidateAnswers, now: Date): AvailabilityView {
  if (!showsAvailability(answers)) return { visible: false, timezone: null, windows: [] };
  return {
    visible: true,
    timezone: answers.location?.timezone ?? null,
    windows: upcomingWindows(answers, now).slice(0, MAX_PROFILE_WINDOWS),
  };
}

/**
 * Whether a time overlaps any of the other person's: by the real moments when both have a time
 * zone, else the same date and part of the day.
 */
export function overlapsAny(window: TimeWindowView, others: readonly TimeWindowView[]): boolean {
  return others.some((other) => {
    if (window.startsAt && window.endsAt && other.startsAt && other.endsAt) {
      return window.startsAt < other.endsAt && other.startsAt < window.endsAt;
    }
    return window.date === other.date && window.slot === other.slot;
  });
}

/**
 * The sender's own upcoming study times to suggest to someone, the ones the other person is
 * free for too first (only when they show their availability, so nothing private leaks).
 */
export function suggestableTimes(
  mine: CandidateAnswers,
  theirs: CandidateAnswers,
  now: Date,
): SuggestableTimesView {
  const theirWindows = showsAvailability(theirs) ? upcomingWindows(theirs, now) : [];
  const items = upcomingWindows(mine, now)
    .map((window) => ({ ...window, bothFree: overlapsAny(window, theirWindows) }))
    .sort((a, b) => Number(b.bothFree) - Number(a.bothFree) || byTime(a, b))
    .slice(0, MAX_SUGGESTABLE_TIMES);
  return { timezone: mine.location?.timezone ?? null, items };
}

/**
 * The times a request suggests, checked against the sender's study times now: at most three,
 * no repeats, each one of their own still ahead. Stored with their time zone.
 */
export function checkSuggestedTimes(
  input: readonly StudyTime[] | undefined,
  mine: CandidateAnswers,
  now: Date,
): StoredSuggestedTime[] {
  if (!input || input.length === 0) return [];
  if (input.length > MAX_SUGGESTED_TIMES) {
    throw invalidField('suggestedTimes', 'too_many', `Suggest up to ${MAX_SUGGESTED_TIMES} times.`);
  }
  const own = new Map(upcomingWindows(mine, now).map((window) => [keyOf(window), window]));
  const seen = new Set<string>();
  const timezone = mine.location?.timezone ?? null;
  return input.map((time) => {
    const key = keyOf(time);
    if (seen.has(key)) {
      throw invalidField('suggestedTimes', 'duplicate', 'Suggest each time once.');
    }
    seen.add(key);
    if (!own.has(key)) {
      throw invalidField(
        'suggestedTimes',
        'not_available',
        'Suggest times from your study days in Availability that are still ahead.',
      );
    }
    return { date: time.date, slot: time.slot, start: time.start, end: time.end, timezone };
  });
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The suggested times stored on a request; anything malformed (or an older row) is dropped. */
export function readSuggestedTimes(value: unknown): StoredSuggestedTime[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    if (typeof item !== 'object' || item === null) return [];
    const { date, slot, start, end, timezone } = item as Record<string, unknown>;
    if (typeof date !== 'string' || !DATE.test(date) || !isSlot(slot)) return [];
    if (typeof start !== 'string' || !TIME.test(start)) return [];
    if (typeof end !== 'string' || !TIME.test(end)) return [];
    return [{ date, slot, start, end, timezone: typeof timezone === 'string' ? timezone : null }];
  });
}

/**
 * The suggested times on a request as one side sees them: those still ahead, `bothFree` when
 * the other person (`free`, already filtered by their privacy choice) is free then too.
 */
export function suggestedTimesView(
  stored: readonly StoredSuggestedTime[],
  free: readonly TimeWindowView[],
  now: Date,
): SuggestedTimeView[] {
  return stored
    .map((time) => windowOf(time, time.timezone))
    .filter((window, index) => isAhead(window, stored[index]?.timezone ?? null, now))
    .map((window) => ({ ...window, bothFree: overlapsAny(window, free) }));
}
