import {
  FACTOR_KEYS,
  MAX_MATCH_PERCENT,
  type FactorKey,
  type MatchingSettings,
  type Rating,
} from './matching.constants';
import { utcOffsetHours } from './timezones';

// The match score between two candidates (0..99) and why. Pure: the catalogue and the
// clock come in through ScoreContext, so the same numbers show in onboarding, Discover
// and the admin Match checker. Partners are matched on exams: only people sharing an exam,
// or preparing for an exam in the same category (the Exam directory category) as one of
// yours, are scored. Profession never counts (it is profile information, not a factor).

type Slot = 'morning' | 'afternoon' | 'evening';

/** The onboarding answers the score reads (the same shape as OnboardingAnswers). */
export interface MatchAnswers {
  readonly location?: { readonly homeCountry: string; readonly timezone: string };
  readonly exam?: {
    readonly exams: readonly {
      readonly examId: string;
      readonly month: string | null;
      readonly subjects?: readonly string[];
      readonly weakAreas?: readonly string[];
    }[];
  };
  readonly subjects?: {
    readonly subjects: readonly string[];
    readonly weakAreas: readonly string[];
  };
  readonly 'study-style'?: { readonly languages: readonly string[] };
  readonly 'exam-days'?: {
    readonly days: readonly { readonly date: string; readonly slot: Slot }[];
  };
  readonly visibility?: {
    /** Only "everyone" lets people on a related exam (same category) find them. */
    readonly visibility?: 'same-exam' | 'everyone' | 'invite-only';
    /** Off: their study days are left off their card and profile. */
    readonly showAvailability?: boolean;
  };
}

/** Exact: they prepare for the same exam. Category: an exam in the same category. */
export type MatchKind = 'exact' | 'category';

export interface ExamCategory {
  readonly id: string;
  readonly name: string;
}

export interface ScoreContext {
  readonly now: Date;
  readonly examName: (examId: string) => string;
  /** The exam's category in the Exam directory; without it exams only match themselves. */
  readonly examCategory?: (examId: string) => ExamCategory | null;
}

export interface FactorScore {
  readonly key: FactorKey;
  readonly score: number;
  readonly detail: string;
}

export interface MatchResult {
  /** The viewer's exam the match is on (the exam a connection request names). */
  readonly examId: string;
  /** Their exam the match is on: the same exam when exact, a same-category one otherwise. */
  readonly theirExamId: string;
  readonly kind: MatchKind;
  readonly percent: number;
  readonly factors: readonly FactorScore[];
}

/** One of the viewer's exams against one of theirs. */
export interface ExamPairing {
  readonly examId: string;
  readonly theirExamId: string;
  readonly kind: MatchKind;
}

/** The exam factor: the same exam always scores above an exam in the same category. */
export const EXAM_FACTOR_SCORES = {
  exactSameMonth: 100,
  exact: 70,
  categorySameMonth: 50,
  category: 35,
} as const;

/**
 * The most same-category pairs scored for one person (two people with 1000 exams each in
 * one category would make 10,000). Pairs come in the order of the viewer's exams, main
 * exam first, so the cut only ever drops pairs on later exams.
 */
export const MAX_CATEGORY_PAIRINGS = 200;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NEUTRAL = 50;

export function examIdsOf(answers: MatchAnswers): string[] {
  return (answers.exam?.exams ?? []).map((exam) => exam.examId);
}

export function sharedExamIds(mine: MatchAnswers, theirs: MatchAnswers): string[] {
  const theirIds = new Set(examIdsOf(theirs));
  return examIdsOf(mine).filter((id) => theirIds.has(id));
}

/** "Sep 2027" from "2027-09", or null. */
export function monthLabel(month: string | null | undefined): string | null {
  const match = /^(\d{4})-(\d{2})$/.exec(month ?? '');
  if (!match) return null;
  const name = MONTHS[Number(match[2]) - 1];
  return name ? `${name} ${match[1]}` : null;
}

/** Subjects and weak areas for one exam: the first exam's are the `subjects` answer. */
export function examSubjects(
  answers: MatchAnswers,
  examId: string,
): { subjects: readonly string[]; weakAreas: readonly string[] } {
  const exams = answers.exam?.exams ?? [];
  const index = exams.findIndex((exam) => exam.examId === examId);
  if (index === 0) {
    return {
      subjects: answers.subjects?.subjects ?? [],
      weakAreas: answers.subjects?.weakAreas ?? [],
    };
  }
  const choice = exams[index];
  return { subjects: choice?.subjects ?? [], weakAreas: choice?.weakAreas ?? [] };
}

const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

function examFactor(
  mine: MatchAnswers,
  theirs: MatchAnswers,
  pairing: ExamPairing,
  ctx: ScoreContext,
): FactorScore {
  const myMonth = mine.exam?.exams.find((exam) => exam.examId === pairing.examId)?.month ?? null;
  const theirMonth =
    theirs.exam?.exams.find((exam) => exam.examId === pairing.theirExamId)?.month ?? null;
  const label = monthLabel(myMonth);
  const sameMonth = Boolean(myMonth && myMonth === theirMonth && label);
  if (pairing.kind === 'exact') {
    const name = ctx.examName(pairing.examId);
    return sameMonth
      ? {
          key: 'exam',
          score: EXAM_FACTOR_SCORES.exactSameMonth,
          detail: `Same exam and month: ${name}, ${label}`,
        }
      : { key: 'exam', score: EXAM_FACTOR_SCORES.exact, detail: `Same exam: ${name}` };
  }
  const related = relatedExamLabel(pairing.theirExamId, ctx);
  return sameMonth
    ? {
        key: 'exam',
        score: EXAM_FACTOR_SCORES.categorySameMonth,
        detail: `Related exam and month: ${related}, ${label}`,
      }
    : { key: 'exam', score: EXAM_FACTOR_SCORES.category, detail: `Related exam: ${related}` };
}

/** "Primary FRCA (Anaesthetics)", or the name alone when the exam has no category. */
export function relatedExamLabel(examId: string, ctx: ScoreContext): string {
  const name = ctx.examName(examId);
  const category = ctx.examCategory?.(examId) ?? null;
  return category ? `${name} (${category.name})` : name;
}

function availabilityFactor(mine: MatchAnswers, theirs: MatchAnswers): FactorScore {
  const myDays = mine['exam-days']?.days ?? [];
  const theirDays = theirs['exam-days']?.days ?? [];
  if (myDays.length === 0 || theirDays.length === 0) {
    return { key: 'availability', score: NEUTRAL, detail: 'Exam days not chosen yet' };
  }
  const theirSlots = new Set(theirDays.map((day) => `${day.date}|${day.slot}`));
  const shared = myDays.filter((day) => theirSlots.has(`${day.date}|${day.slot}`)).length;
  return {
    key: 'availability',
    score: Math.round((shared / myDays.length) * 100),
    detail:
      shared > 0
        ? `${plural(shared, 'exam day', 'exam days')} in common`
        : 'No exam days in common',
  };
}

function subjectsFactor(
  mine: MatchAnswers,
  theirs: MatchAnswers,
  pairing: ExamPairing,
): FactorScore {
  const { subjects } = examSubjects(mine, pairing.examId);
  if (subjects.length === 0) {
    return { key: 'subjects', score: NEUTRAL, detail: 'Subjects not chosen yet' };
  }
  const theirSubjects = new Set(examSubjects(theirs, pairing.theirExamId).subjects);
  const shared = subjects.filter((subject) => theirSubjects.has(subject)).length;
  return {
    key: 'subjects',
    score: Math.round((shared / subjects.length) * 100),
    detail:
      shared > 0 ? `${plural(shared, 'subject', 'subjects')} in common` : 'No subjects in common',
  };
}

function weakAreasFactor(
  mine: MatchAnswers,
  theirs: MatchAnswers,
  pairing: ExamPairing,
): FactorScore {
  const { weakAreas } = examSubjects(mine, pairing.examId);
  if (weakAreas.length === 0) {
    return { key: 'weakAreas', score: NEUTRAL, detail: 'Weak areas not chosen yet' };
  }
  const their = examSubjects(theirs, pairing.theirExamId);
  const theirWeak = new Set(their.weakAreas);
  const strong = new Set(their.subjects.filter((subject) => !theirWeak.has(subject)));
  const covered = weakAreas.filter((area) => strong.has(area));
  const [first] = covered;
  let detail = 'Not strong in your weak areas';
  if (covered.length === 1 && first) detail = `Strong in ${first}, your weak area`;
  if (covered.length > 1) detail = `Strong in ${covered.length} of your weak areas`;
  return { key: 'weakAreas', score: Math.round((covered.length / weakAreas.length) * 100), detail };
}

/** "GMT+1", "GMT-3:30", "GMT+0". */
export function gmtLabel(offset: number): string {
  const sign = offset < 0 ? '-' : '+';
  const absolute = Math.abs(offset);
  const hours = Math.floor(absolute);
  const minutes = Math.round((absolute - hours) * 60);
  return `GMT${sign}${hours}${minutes ? `:${String(minutes).padStart(2, '0')}` : ''}`;
}

function hoursPhrase(hours: number): string {
  return hours === 1 ? '1 hour' : `${hours} hours`;
}

const TIMEZONE_STEPS: readonly [number, number][] = [
  [0, 100],
  [1, 85],
  [2, 70],
  [4, 40],
];

function timezoneFactor(mine: MatchAnswers, theirs: MatchAnswers, ctx: ScoreContext): FactorScore {
  const myOffset = mine.location ? utcOffsetHours(mine.location.timezone, ctx.now) : null;
  const theirOffset = theirs.location ? utcOffsetHours(theirs.location.timezone, ctx.now) : null;
  if (myOffset === null || theirOffset === null) {
    return { key: 'timezone', score: NEUTRAL, detail: 'Timezone not shared' };
  }
  const difference = theirOffset - myOffset;
  const distance = Math.abs(difference);
  const score = TIMEZONE_STEPS.find(([limit]) => distance <= limit)?.[1] ?? 10;
  if (distance === 0) {
    return { key: 'timezone', score, detail: `Same timezone (${gmtLabel(theirOffset)})` };
  }
  const way = difference > 0 ? 'ahead of' : 'behind';
  return { key: 'timezone', score, detail: `${hoursPhrase(distance)} ${way} you` };
}

/** percent = round(Σ weight × score / 100), at most 99. */
export function weightedPercent(
  factors: readonly FactorScore[],
  weights: MatchingSettings['weights'],
): number {
  const total = factors.reduce((sum, factor) => sum + weights[factor.key] * factor.score, 0);
  return Math.min(Math.round(total / 100), MAX_MATCH_PERCENT);
}

/** The score on one pairing of the viewer's exam with theirs (the same exam when exact). */
export function scoreForExam(
  mine: MatchAnswers,
  theirs: MatchAnswers,
  pairing: ExamPairing | string,
  weights: MatchingSettings['weights'],
  ctx: ScoreContext,
): MatchResult {
  const pair: ExamPairing =
    typeof pairing === 'string'
      ? { examId: pairing, theirExamId: pairing, kind: 'exact' }
      : pairing;
  const byKey: Record<FactorKey, FactorScore> = {
    exam: examFactor(mine, theirs, pair, ctx),
    availability: availabilityFactor(mine, theirs),
    subjects: subjectsFactor(mine, theirs, pair),
    weakAreas: weakAreasFactor(mine, theirs, pair),
    timezone: timezoneFactor(mine, theirs, ctx),
  };
  const factors = FACTOR_KEYS.map((key) => byKey[key]);
  return {
    examId: pair.examId,
    theirExamId: pair.theirExamId,
    kind: pair.kind,
    percent: weightedPercent(factors, weights),
    factors,
  };
}

/**
 * How the viewer's exams meet theirs: the shared exams when there are any ("exact"),
 * otherwise every pair of a viewer's exam and one of theirs in the same category
 * ("category"). Exams without a category only meet themselves, and category pairs need
 * them to have chosen "Everyone on StudiPod" ("Candidates preparing for my exam" promises
 * their own exam only). With `examId` only that exam of the viewer's is paired.
 */
export function examPairings(
  mine: MatchAnswers,
  theirs: MatchAnswers,
  ctx: ScoreContext,
  examId?: string,
): ExamPairing[] {
  const myIds = examIdsOf(mine).filter((id) => examId === undefined || id === examId);
  const theirIds = examIdsOf(theirs);
  const theirSet = new Set(theirIds);
  const exact = myIds.filter((id) => theirSet.has(id));
  if (exact.length > 0) {
    return exact.map((id) => ({ examId: id, theirExamId: id, kind: 'exact' }));
  }
  const categoryOf = ctx.examCategory;
  if (!categoryOf || theirs.visibility?.visibility !== 'everyone') return [];
  const theirsByCategory = new Map<string, string[]>();
  for (const id of theirIds) {
    const category = categoryOf(id);
    if (!category) continue;
    theirsByCategory.set(category.id, [...(theirsByCategory.get(category.id) ?? []), id]);
  }
  return myIds
    .flatMap((id) => {
      const category = categoryOf(id);
      const related = category ? (theirsByCategory.get(category.id) ?? []) : [];
      return related.map((theirExamId): ExamPairing => ({
        examId: id,
        theirExamId,
        kind: 'category',
      }));
    })
    .slice(0, MAX_CATEGORY_PAIRINGS);
}

/**
 * The best match: on one of the viewer's exams (Discover's chosen exam) or, without one,
 * on any. A shared exam always wins over an exam in the same category; among the same
 * kind the best score wins. Null when they share no exam and no category (on the chosen
 * exam, when given).
 */
export function scoreMatch(
  mine: MatchAnswers,
  theirs: MatchAnswers,
  weights: MatchingSettings['weights'],
  ctx: ScoreContext,
  examId?: string,
): MatchResult | null {
  let best: MatchResult | null = null;
  for (const pairing of examPairings(mine, theirs, ctx, examId)) {
    const result = scoreForExam(mine, theirs, pairing, weights, ctx);
    if (!best || result.percent > best.percent) best = result;
  }
  return best;
}

export function ratingFor(percent: number, ratings: MatchingSettings['ratings']): Rating {
  if (percent >= ratings.excellent) return 'excellent';
  if (percent >= ratings.veryGood) return 'veryGood';
  if (percent >= ratings.good) return 'good';
  return 'fair';
}
