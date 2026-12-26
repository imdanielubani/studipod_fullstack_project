import type { MatchKind } from '@/features/matching/api/contract';

/**
 * How the development mock matches people, following the backend's rules: people on the
 * same exam, then people on another exam in the same Exam directory category (a related
 * exam), who are shown only when they chose "Everyone on StudiPod". Exams without a category
 * only match themselves. Exact matches always come first.
 */

/** The viewer's exams in the mock (My exams), main one first. */
export const MOCK_EXAMS = [
  { id: 'final-frca', name: 'Final FRCA' },
  { id: 'primary-frca', name: 'Primary FRCA' },
] as const;

/** The months the viewer chose for their exams, for "Also preparing for… in Sep 2027". */
export const MOCK_MY_MONTHS: Readonly<Record<string, string>> = {
  'final-frca': '2027-09',
  'primary-frca': '2027-03',
};

/** The admin defaults (Matching › Configuration). */
export const MOCK_MINIMUM_SCORE = 40;

/** Exams only other people prepare for. */
const OTHER_EXAMS: Readonly<Record<string, string>> = {
  'edaic-part-1': 'EDAIC Part I',
  'edaic-part-2': 'EDAIC Part II',
  'mrcp-part-1': 'MRCP Part 1',
  'usmle-step-1': 'USMLE Step 1',
};

const EXAM_NAMES: Readonly<Record<string, string>> = {
  ...Object.fromEntries(MOCK_EXAMS.map((exam) => [exam.id, exam.name])),
  ...OTHER_EXAMS,
};

/** Exam directory categories; an exam missing here has none. */
const EXAM_CATEGORIES: Readonly<Record<string, string>> = {
  'final-frca': 'Anaesthetics',
  'primary-frca': 'Anaesthetics',
  'edaic-part-1': 'Anaesthetics',
  'edaic-part-2': 'Anaesthetics',
  'mrcp-part-1': 'Internal medicine',
};

export function examNameOf(id: string): string {
  return EXAM_NAMES[id] ?? id;
}

export function categoryOf(examId: string): string | null {
  return EXAM_CATEGORIES[examId] ?? null;
}

/** Who can be matched: their exams (main first), who may find them, and their score. */
export type Matchable = {
  id: string;
  exams: readonly { id: string }[];
  visibility: 'same-exam' | 'everyone';
  match: number;
};

/**
 * How someone matched the viewer: the viewer's exam, theirs, whether it's the same one, and
 * every exam of the viewer's they share (primary first; empty for a related match).
 */
export type MockMatch = {
  kind: MatchKind;
  examId: string;
  theirExamId: string;
  sharedExamIds: readonly string[];
};

/** The viewer's primary exam in the mock: the onboarding exam, first in My exams. */
export const MOCK_PRIMARY_EXAM_ID: string = MOCK_EXAMS[0].id;

/**
 * Someone's best match on the viewer's exams (`myExamIds`, or just the chosen one): the same
 * exam first; else, when they let everyone find them, an exam in the same category. Null
 * when they match on neither.
 */
export function matchOf(person: Matchable, myExamIds: readonly string[]): MockMatch | null {
  const theirIds = new Set(person.exams.map((exam) => exam.id));
  // Every shared exam in the viewer's order (primary first), whatever exam was chosen.
  const sharedExamIds = MOCK_EXAMS.map((exam) => exam.id as string).filter((id) =>
    theirIds.has(id),
  );
  const onChosen = sharedExamIds.filter((id) => myExamIds.includes(id));
  const named = onChosen.includes(MOCK_PRIMARY_EXAM_ID) ? MOCK_PRIMARY_EXAM_ID : onChosen[0];
  if (named) return { kind: 'exact', examId: named, theirExamId: named, sharedExamIds };
  if (person.visibility !== 'everyone') return null;
  for (const examId of myExamIds) {
    const category = categoryOf(examId);
    if (!category) continue;
    const related = person.exams.find((exam) => categoryOf(exam.id) === category);
    if (related) return { kind: 'category', examId, theirExamId: related.id, sharedExamIds: [] };
  }
  return null;
}

type Matched<T> = { person: T; match: MockMatch };

const byScore = <T extends Matchable>(a: Matched<T>, b: Matched<T>) =>
  b.person.match - a.person.match || a.person.id.localeCompare(b.person.id);

/** Shared exams before related ones; more shared first; then the viewer's primary exam. */
function byExams<T extends Matchable>(a: Matched<T>, b: Matched<T>): number {
  const kind = Number(a.match.kind === 'category') - Number(b.match.kind === 'category');
  const primary = (entry: Matched<T>) =>
    Number(entry.match.sharedExamIds.includes(MOCK_PRIMARY_EXAM_ID));
  return (
    kind || b.match.sharedExamIds.length - a.match.sharedExamIds.length || primary(b) - primary(a)
  );
}

/**
 * Discover's order (Best match): exact matches before related ones; more shared exams first,
 * then the viewer's primary exam, then the score. Recommendations (Home) put people at or
 * above the minimum score before the rest right after the exams.
 */
export function orderMatches<T extends Matchable>(
  matched: readonly Matched<T>[],
  recommended: boolean,
): Matched<T>[] {
  const below = (entry: Matched<T>) =>
    recommended ? Number(entry.person.match < MOCK_MINIMUM_SCORE) : 0;
  return [...matched].sort((a, b) => byExams(a, b) || below(a) - below(b) || byScore(a, b));
}
