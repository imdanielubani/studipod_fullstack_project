import type { MatchKind } from './contract';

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

/** How someone matched the viewer: the viewer's exam, theirs, and whether it's the same one. */
export type MockMatch = { kind: MatchKind; examId: string; theirExamId: string };

/**
 * Someone's best match on the viewer's exams (`myExamIds`, or just the chosen one): the same
 * exam first; else, when they let everyone find them, an exam in the same category. Null
 * when they match on neither.
 */
export function matchOf(person: Matchable, myExamIds: readonly string[]): MockMatch | null {
  for (const exam of person.exams) {
    if (myExamIds.includes(exam.id)) {
      return { kind: 'exact', examId: exam.id, theirExamId: exam.id };
    }
  }
  if (person.visibility !== 'everyone') return null;
  for (const examId of myExamIds) {
    const category = categoryOf(examId);
    if (!category) continue;
    const related = person.exams.find((exam) => categoryOf(exam.id) === category);
    if (related) return { kind: 'category', examId, theirExamId: related.id };
  }
  return null;
}

type Matched<T> = { person: T; match: MockMatch };

const byScore = <T extends Matchable>(a: Matched<T>, b: Matched<T>) =>
  b.person.match - a.person.match || a.person.id.localeCompare(b.person.id);

/**
 * Discover's order: exact matches, best first, then related ones. Recommendations (Home):
 * exact at or above the minimum score, related at or above it, exact below, related below.
 */
export function orderMatches<T extends Matchable>(
  matched: readonly Matched<T>[],
  recommended: boolean,
): Matched<T>[] {
  const best = [...matched].sort(byScore);
  const exact = best.filter((entry) => entry.match.kind === 'exact');
  const related = best.filter((entry) => entry.match.kind === 'category');
  if (!recommended) return [...exact, ...related];
  const reaches = (entry: Matched<T>) => entry.person.match >= MOCK_MINIMUM_SCORE;
  const below = (entry: Matched<T>) => !reaches(entry);
  return [
    ...exact.filter(reaches),
    ...related.filter(reaches),
    ...exact.filter(below),
    ...related.filter(below),
  ];
}
