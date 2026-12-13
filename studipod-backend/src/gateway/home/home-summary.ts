import { STEP_IDS, type StepId } from '../onboarding/onboarding.constants';
import { completionOf } from '../onboarding/onboarding-summaries';
import type { HomeWeek } from './home-week';

// What the webapp Home shows that no other route gives: this week's sessions and practice
// time, and what is missing from the profile. Pure, so the rules are unit tested.

/** Something the candidate can add to reach 100%: an onboarding step, or a photo. */
export type ProfileItem = StepId | 'photo';

export interface HomeView {
  readonly week: { readonly startsAt: string; readonly endsAt: string; readonly timeZone: string };
  /** Booked sessions (confirmed or completed) starting this week. */
  readonly sessionsThisWeek: number;
  /** Minutes of sessions this week that have ended and that the candidate attended. */
  readonly practiceMinutesThisWeek: number;
  readonly profile: {
    readonly completion: number;
    /** Steps in onboarding order, then the photo. Empty at 100%. */
    readonly missing: readonly ProfileItem[];
  };
}

/** The candidate's seat in a session, with the session's time and status. */
export interface HomeSeat {
  readonly noShowAt: Date | null;
  readonly noShowReversedAt: Date | null;
  readonly session: {
    readonly status: string;
    readonly startsAt: Date;
    readonly endsAt: Date;
    readonly minutes: number;
  };
}

const BOOKED_STATUSES: ReadonlySet<string> = new Set(['CONFIRMED', 'COMPLETED']);

function isMarkedAbsent(seat: HomeSeat): boolean {
  return seat.noShowAt !== null && seat.noShowReversedAt === null;
}

/**
 * Sessions and practice time for the week. Seats must be accepted and not left; cancelled,
 * declined, expired and no-show sessions never count. Practice is a session that has
 * ended, unless the candidate was marked as not joining it.
 */
export function weekTotals(
  seats: readonly HomeSeat[],
  week: HomeWeek,
  now: Date,
): { sessions: number; practiceMinutes: number } {
  let sessions = 0;
  let practiceMinutes = 0;
  for (const seat of seats) {
    const { status, startsAt, endsAt, minutes } = seat.session;
    const isThisWeek = startsAt >= week.startsAt && startsAt < week.endsAt;
    if (!BOOKED_STATUSES.has(status) || !isThisWeek) continue;
    sessions += 1;
    if (endsAt <= now && !isMarkedAbsent(seat)) practiceMinutes += minutes;
  }
  return { sessions, practiceMinutes };
}

/** Completion as onboarding counts it, and what is still missing. */
export function profileOf(
  answeredSteps: readonly string[],
  hasPhoto: boolean,
): HomeView['profile'] {
  const answered = STEP_IDS.filter((step) => answeredSteps.includes(step));
  const missing: readonly ProfileItem[] = [
    ...STEP_IDS.filter((step) => !answered.includes(step)),
    ...(hasPhoto ? [] : (['photo'] as const)),
  ];
  return { completion: completionOf(answered, hasPhoto), missing };
}
