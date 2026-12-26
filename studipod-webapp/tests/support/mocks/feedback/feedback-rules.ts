import {
  FEEDBACK_EDIT_HOURS,
  FEEDBACK_WINDOW_DAYS,
  type FeedbackStatus,
  type GivenFeedback,
} from '@/features/feedback/api/contract';

/**
 * The feedback rules studipod-backend applies, for the mock APIs: a completed
 * session that someone else took part in can be rated for 7 days after it ends, once, and
 * what you gave can be changed for 24 hours.
 */

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

export type FeedbackSubjectFacts = {
  /** The session took place (completed) and you were in it. */
  isCompleted: boolean;
  /** Someone besides you took part. */
  hasPartners: boolean;
  endsAt: string;
};

export function closesAtOf(endsAt: string): string {
  return new Date(Date.parse(endsAt) + FEEDBACK_WINDOW_DAYS * DAY_MS).toISOString();
}

export function editableUntilOf(createdAt: string): string {
  return new Date(Date.parse(createdAt) + FEEDBACK_EDIT_HOURS * HOUR_MS).toISOString();
}

export function feedbackStatusOf(
  facts: FeedbackSubjectFacts,
  given: GivenFeedback | undefined,
  now: Date,
): FeedbackStatus {
  if (!facts.isCompleted || !facts.hasPartners) return 'unavailable';
  if (given) return 'given';
  return now.getTime() <= Date.parse(closesAtOf(facts.endsAt)) ? 'open' : 'closed';
}

export function canEditGiven(given: GivenFeedback | undefined, now: Date): boolean {
  return given !== undefined && now.getTime() <= Date.parse(editableUntilOf(given.createdAt));
}
