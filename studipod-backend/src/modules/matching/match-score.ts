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
// and the admin Match checker.

type Slot = 'morning' | 'afternoon' | 'evening';

/** The onboarding answers the score reads (the same shape as OnboardingAnswers). */
export interface MatchAnswers {
  readonly location?: { readonly homeCountry: string; readonly timezone: string };
  readonly profession?: { readonly professionId: string | null };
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
    readonly showProfession: boolean;
    /** Off: their study days are left off their card and profile. */
    readonly showAvailability?: boolean;
  };
}

export interface ScoreContext {
  readonly now: Date;
  examName(examId: string): string;
  /** The category of a profession, or null when unknown. */
  professionGroup(professionId: string): string | null;
  professionName(professionId: string): string | null;
}

export interface FactorScore {
  readonly key: FactorKey;
  readonly score: number;
  readonly detail: string;
}

export interface MatchResult {
  readonly examId: string;
  readonly percent: number;
  readonly factors: readonly FactorScore[];
}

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
  examId: string,
  ctx: ScoreContext,
): FactorScore {
  const name = ctx.examName(examId);
  const myMonth = mine.exam?.exams.find((exam) => exam.examId === examId)?.month ?? null;
  const theirMonth = theirs.exam?.exams.find((exam) => exam.examId === examId)?.month ?? null;
  const label = monthLabel(myMonth);
  if (myMonth && myMonth === theirMonth && label) {
    return { key: 'exam', score: 100, detail: `Same exam and month: ${name}, ${label}` };
  }
  return { key: 'exam', score: 70, detail: `Same exam: ${name}` };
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

function subjectsFactor(mine: MatchAnswers, theirs: MatchAnswers, examId: string): FactorScore {
  const { subjects } = examSubjects(mine, examId);
  if (subjects.length === 0) {
    return { key: 'subjects', score: NEUTRAL, detail: 'Subjects not chosen yet' };
  }
  const theirSubjects = new Set(examSubjects(theirs, examId).subjects);
  const shared = subjects.filter((subject) => theirSubjects.has(subject)).length;
  return {
    key: 'subjects',
    score: Math.round((shared / subjects.length) * 100),
    detail:
      shared > 0 ? `${plural(shared, 'subject', 'subjects')} in common` : 'No subjects in common',
  };
}

function weakAreasFactor(mine: MatchAnswers, theirs: MatchAnswers, examId: string): FactorScore {
  const { weakAreas } = examSubjects(mine, examId);
  if (weakAreas.length === 0) {
    return { key: 'weakAreas', score: NEUTRAL, detail: 'Weak areas not chosen yet' };
  }
  const their = examSubjects(theirs, examId);
  const theirWeak = new Set(their.weakAreas);
  const strong = new Set(their.subjects.filter((subject) => !theirWeak.has(subject)));
  const covered = weakAreas.filter((area) => strong.has(area));
  const [first] = covered;
  let detail = 'Not strong in your weak areas';
  if (covered.length === 1 && first) detail = `Strong in ${first}, your weak area`;
  if (covered.length > 1) detail = `Strong in ${covered.length} of your weak areas`;
  return { key: 'weakAreas', score: Math.round((covered.length / weakAreas.length) * 100), detail };
}

function professionFactor(
  mine: MatchAnswers,
  theirs: MatchAnswers,
  ctx: ScoreContext,
): FactorScore {
  if (theirs.visibility && !theirs.visibility.showProfession) {
    return { key: 'profession', score: NEUTRAL, detail: 'Profession hidden' };
  }
  const myId = mine.profession?.professionId;
  const theirId = theirs.profession?.professionId;
  if (!myId || !theirId)
    return { key: 'profession', score: NEUTRAL, detail: 'Profession not shared' };
  if (myId === theirId) {
    const name = ctx.professionName(theirId);
    return {
      key: 'profession',
      score: 100,
      detail: name ? `Same profession: ${name}` : 'Same profession',
    };
  }
  const group = ctx.professionGroup(myId);
  if (group && group === ctx.professionGroup(theirId)) {
    return { key: 'profession', score: 60, detail: 'Related profession' };
  }
  return { key: 'profession', score: 20, detail: 'Different profession' };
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

export function scoreForExam(
  mine: MatchAnswers,
  theirs: MatchAnswers,
  examId: string,
  weights: MatchingSettings['weights'],
  ctx: ScoreContext,
): MatchResult {
  const byKey: Record<FactorKey, FactorScore> = {
    exam: examFactor(mine, theirs, examId, ctx),
    availability: availabilityFactor(mine, theirs),
    subjects: subjectsFactor(mine, theirs, examId),
    weakAreas: weakAreasFactor(mine, theirs, examId),
    profession: professionFactor(mine, theirs, ctx),
    timezone: timezoneFactor(mine, theirs, ctx),
  };
  const factors = FACTOR_KEYS.map((key) => byKey[key]);
  return { examId, percent: weightedPercent(factors, weights), factors };
}

/**
 * The score on one exam (Discover's chosen exam) or, without one, on the shared exam
 * that scores best. Null when they share no exam (or not the chosen one).
 */
export function scoreMatch(
  mine: MatchAnswers,
  theirs: MatchAnswers,
  weights: MatchingSettings['weights'],
  ctx: ScoreContext,
  examId?: string,
): MatchResult | null {
  const shared = sharedExamIds(mine, theirs);
  const candidates = examId ? shared.filter((id) => id === examId) : shared;
  let best: MatchResult | null = null;
  for (const id of candidates) {
    const result = scoreForExam(mine, theirs, id, weights, ctx);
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
