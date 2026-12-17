import type { CatalogueSnapshot } from '../catalogue/catalogue-snapshot';
import type { MatchingSettings } from './matching.constants';
import {
  monthLabel,
  relatedExamLabel,
  type MatchAnswers,
  type MatchResult,
  type ScoreContext,
} from './match-score';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SLOT_PLURALS = { morning: 'mornings', afternoon: 'afternoons', evening: 'evenings' } as const;
const MOST_DAYS_SHOWN = 3;
const MOST_CHECK_REASONS = 2;
/** A factor this weak is not a reason to connect. */
const WEAKEST_REASON = 60;

/** "Tue & Thu evenings" from the exam days they chose, or null when they chose none. */
export function availabilityDays(answers: MatchAnswers): string | null {
  const days = answers['exam-days']?.days ?? [];
  if (days.length === 0) return null;
  const weekdays = [...new Set(days.map((day) => new Date(`${day.date}T00:00:00Z`).getUTCDay()))]
    .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
    .slice(0, MOST_DAYS_SHOWN)
    .map((index) => WEEKDAYS[index]);
  const slots = [...new Set(days.map((day) => day.slot))];
  const slot = slots.length === 1 && slots[0] ? ` ${SLOT_PLURALS[slots[0]]}` : '';
  return `${weekdays.join(' & ')}${slot}`;
}

export interface MatchReason {
  readonly kind: 'check' | 'time';
  readonly text: string;
}

/** The most shared exams named on a card; the rest are "and 2 more". */
export const MOST_EXAMS_NAMED = 2;

/**
 * "Final FRCA", "Final FRCA and Primary FRCA", "Final FRCA, Primary FRCA and 2 more": the
 * shared exams in the viewer's order (their primary exam first).
 */
export function sharedExamsPhrase(names: readonly string[]): string {
  const named = names.slice(0, MOST_EXAMS_NAMED);
  const rest = names.length - named.length;
  if (rest > 0) return `${named.join(', ')} and ${rest} more`;
  if (named.length === 2) return `${named[0]} and ${named[1]}`;
  return named[0] ?? '';
}

/**
 * The exam line, always first on a card: "Also preparing for Final FRCA" (" in Sep 2027"
 * when only one exam is shared and the month is the same too), "Also preparing for Final
 * FRCA and Primary FRCA", "… and 2 more" beyond two, for shared exams; "Preparing for a
 * related exam: Primary FRCA (Anaesthetics)" for an exam in the same category.
 */
export function examReason(
  result: Pick<MatchResult, 'examId' | 'theirExamId' | 'kind'> &
    Partial<Pick<MatchResult, 'sharedExamIds'>>,
  mine: MatchAnswers,
  theirs: MatchAnswers,
  ctx: ScoreContext,
): MatchReason {
  if (result.kind === 'category') {
    return {
      kind: 'check',
      text: `Preparing for a related exam: ${relatedExamLabel(result.theirExamId, ctx)}`,
    };
  }
  const myMonth = mine.exam?.exams.find((exam) => exam.examId === result.examId)?.month ?? null;
  const theirMonth =
    theirs.exam?.exams.find((exam) => exam.examId === result.theirExamId)?.month ?? null;
  const shared = result.sharedExamIds?.length ? result.sharedExamIds : [result.examId];
  if (shared.length > 1) {
    return {
      kind: 'check',
      text: `Also preparing for ${sharedExamsPhrase(shared.map((id) => ctx.examName(id)))}`,
    };
  }
  const label = myMonth && myMonth === theirMonth ? monthLabel(myMonth) : null;
  const name = ctx.examName(result.examId);
  return { kind: 'check', text: `Also preparing for ${name}${label ? ` in ${label}` : ''}` };
}

/**
 * The lines on a Discover card: the exam line (`examReason`), the strongest other factor
 * when it is strong enough, and when they are free.
 */
export function reasonsFor(
  result: MatchResult,
  weights: MatchingSettings['weights'],
  mine: MatchAnswers,
  theirs: MatchAnswers,
  ctx: ScoreContext,
): MatchReason[] {
  const others = result.factors
    .filter(
      (factor) =>
        factor.key !== 'availability' && factor.key !== 'exam' && factor.score >= WEAKEST_REASON,
    )
    .sort((a, b) => b.score - a.score || weights[b.key] - weights[a.key])
    .slice(0, MOST_CHECK_REASONS - 1)
    .map((factor): MatchReason => ({ kind: 'check', text: factor.detail }));
  const checks =
    result.factors.length > 0 ? [examReason(result, mine, theirs, ctx), ...others] : others;
  // "When you're usually free" off in Settings: no study days on their card.
  if (theirs.visibility?.showAvailability === false) return checks;
  return [...checks, { kind: 'time', text: availabilityDays(theirs) ?? 'Flexible times' }];
}

/** The catalogue lookups the score needs. */
export function scoreContext(catalogue: CatalogueSnapshot, now: Date): ScoreContext {
  return {
    now,
    examName: (examId) => catalogue.exam(examId)?.name ?? examId,
    examCategory: (examId) => catalogue.examCategory(examId),
  };
}
