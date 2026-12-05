export { MAX_MY_EXAMS } from '../../modules/catalogue/catalogue-request-apply';

/** Exam directory and My exams limits (webapp src/features/examinations/api/contract.ts). */
export const EXAMS_RULES = {
  /** Longest search the directory accepts, as the webapp's search field. */
  maxQueryLength: 100,
  /** Candidates whose UTC offset is within this many minutes count as "in your timezone". */
  nearbyOffsetMinutes: 60,
} as const;

export const EXAMS_ERROR_CODES = {
  limit: 'MY_EXAMS_LIMIT',
  lastExam: 'MY_EXAMS_LAST_EXAM',
} as const;
