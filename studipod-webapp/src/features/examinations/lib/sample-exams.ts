import { chipKey } from '@/features/onboarding/components/subjects/chip-list';

/**
 * My examinations content until the page has its data. Everything here is sample data from
 * the design; nothing comes from an API. Dates that move with time (last practised, upcoming
 * sessions) are stored as offsets from today, so the page always reads as it does in the
 * design.
 */

export type ExamId = 'final-frca' | 'fficm-final';

export type ExamSubject = {
  name: string;
  /** Sessions on this subject for this exam. */
  sessions: number;
  /** Days before today it was last practised; null when it hasn't been yet. */
  lastPractisedDaysAgo: number | null;
};

export type UpcomingSession = {
  id: string;
  topic: string;
  partner: string;
  /** Days from today, and the local start hour. */
  inDays: number;
  hour: number;
};

export type SampleExam = {
  id: ExamId;
  name: string;
  country: string;
  /** Exam day, ISO date. */
  date: string;
  /** First names of partners preparing for it with the candidate. */
  partners: readonly string[];
  sessions: number;
  practisedMinutes: number;
  subjects: readonly ExamSubject[];
  weakAreas: readonly string[];
  upcoming: readonly UpcomingSession[];
  /** Just added from the Exam directory: shows a "New" badge. */
  isNew?: boolean;
};

export const FINAL_FRCA: SampleExam = {
  id: 'final-frca',
  name: 'Final FRCA',
  country: 'United Kingdom',
  date: '2027-09-15',
  partners: ['Chidi', 'Sarah', 'Rahul', 'Ben'],
  sessions: 19,
  practisedMinutes: 17 * 60 + 25,
  subjects: [
    { name: 'Clinical anaesthesia', sessions: 5, lastPractisedDaysAgo: 6 },
    { name: 'Pharmacology', sessions: 6, lastPractisedDaysAgo: 8 },
    { name: 'Physiology', sessions: 3, lastPractisedDaysAgo: 14 },
    { name: 'Physics & clinical measurement', sessions: 2, lastPractisedDaysAgo: 3 },
    { name: 'Intensive care medicine', sessions: 2, lastPractisedDaysAgo: 22 },
    { name: 'Paediatric anaesthesia', sessions: 1, lastPractisedDaysAgo: 30 },
  ],
  weakAreas: ['Physics & clinical measurement', 'Paediatric anaesthesia'],
  upcoming: [
    { id: 'u1', topic: 'Pharmacology practice', partner: 'Sarah Kelly', inDays: 0, hour: 19 },
    {
      id: 'u2',
      topic: 'Physics & clinical measurement',
      partner: 'Rahul Patel',
      inDays: 2,
      hour: 10,
    },
    { id: 'u3', topic: 'Exam practice', partner: 'Chidi Okafor', inDays: 5, hour: 19 },
  ],
};

export const FFICM_FINAL: SampleExam = {
  id: 'fficm-final',
  name: 'FFICM Final',
  country: 'United Kingdom',
  date: '2028-04-14',
  partners: [],
  sessions: 0,
  practisedMinutes: 0,
  subjects: [
    { name: 'Organ support', sessions: 0, lastPractisedDaysAgo: null },
    { name: 'Sepsis & infection', sessions: 0, lastPractisedDaysAgo: null },
    { name: 'Transfer medicine', sessions: 0, lastPractisedDaysAgo: null },
  ],
  weakAreas: ['Transfer medicine'],
  upcoming: [],
};

export const SAMPLE_EXAMS: Record<ExamId, SampleExam> = {
  'final-frca': FINAL_FRCA,
  'fficm-final': FFICM_FINAL,
};

/** Support reference shown under the error state (sample). */
export const SAMPLE_ERROR_REFERENCE = '9QX2-07';

export function findSampleExam(id: string): SampleExam | null {
  return Object.hasOwn(SAMPLE_EXAMS, id) ? SAMPLE_EXAMS[id as ExamId] : null;
}

/* ---------------------------------------------------------------- previews */

export const EXAMS_PREVIEWS = ['default', 'added', 'loading', 'error'] as const;
export type ExamsPreview = (typeof EXAMS_PREVIEWS)[number];

/** `?preview=` value → a design state of the list; anything unknown is the default. */
export function parseExamsPreview(value: string | string[] | undefined): ExamsPreview {
  return typeof value === 'string' && (EXAMS_PREVIEWS as readonly string[]).includes(value)
    ? (value as ExamsPreview)
    : 'default';
}

/**
 * The list for a preview: Final FRCA alone (default), or with FFICM Final just added from
 * the Exam directory (`added`).
 */
export function sampleExamList(preview: ExamsPreview): readonly SampleExam[] {
  return preview === 'added' ? [FINAL_FRCA, { ...FFICM_FINAL, isNew: true }] : [FINAL_FRCA];
}

export const DETAIL_TABS = ['overview', 'subjects'] as const;
export type DetailTab = (typeof DETAIL_TABS)[number];

export function parseDetailTab(value: string | string[] | undefined): DetailTab {
  return value === 'subjects' ? 'subjects' : 'overview';
}

/* ---------------------------------------------------------------- derived */

export function isWeakArea(exam: Pick<SampleExam, 'weakAreas'>, subject: string): boolean {
  const key = chipKey(subject);
  return exam.weakAreas.some((area) => chipKey(area) === key);
}

/**
 * Saves the subjects editor into the exam: subjects kept keep their sessions and dates, new
 * ones start unpractised. Session history is never deleted, so the exam's totals stay put.
 */
export function applySubjectEdits(
  exam: SampleExam,
  subjects: readonly string[],
  weakAreas: readonly string[],
): SampleExam {
  const byKey = new Map(exam.subjects.map((subject) => [chipKey(subject.name), subject]));
  return {
    ...exam,
    subjects: subjects.map(
      (name) => byKey.get(chipKey(name)) ?? { name, sessions: 0, lastPractisedDaysAgo: null },
    ),
    weakAreas: [...weakAreas],
  };
}

/** "17 h 25 m" from minutes. */
export function practisedTime(minutes: number): { hours: number; minutes: number } {
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

/** Bar length for a subject on phones: its sessions against the most-practised subject. */
export function subjectShare(subject: ExamSubject, subjects: readonly ExamSubject[]): number {
  const most = Math.max(0, ...subjects.map((item) => item.sessions));
  return most === 0 ? 0 : subject.sessions / most;
}
