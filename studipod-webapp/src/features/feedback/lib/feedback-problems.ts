import { COMMON_ERROR_CODES, isApiError } from '@/lib/api/api-error';

import { FEEDBACK_ERROR_CODES as CODES } from '../api/contract';

/** A feedback error the page explains in its own words (`Feedback.problems.*`). */
export type FeedbackProblem =
  | 'notFound'
  | 'unavailable'
  | 'closed'
  | 'alreadyGiven'
  | 'editClosed'
  | 'alreadyReported'
  | 'invalid'
  | 'rateLimited'
  | 'offline'
  | 'other';

const BY_CODE: Record<string, FeedbackProblem> = {
  [CODES.sessionNotFound]: 'notFound',
  [CODES.notFound]: 'notFound',
  [CODES.unavailable]: 'unavailable',
  [CODES.closed]: 'closed',
  [CODES.alreadyGiven]: 'alreadyGiven',
  [CODES.editClosed]: 'editClosed',
  [CODES.alreadyReported]: 'alreadyReported',
  [COMMON_ERROR_CODES.validationFailed]: 'invalid',
  [COMMON_ERROR_CODES.rateLimited]: 'rateLimited',
};

export function feedbackProblemOf(error: unknown): FeedbackProblem {
  if (!isApiError(error)) return 'other';
  if (error.isNetworkError) return 'offline';
  if (error.status === 429) return 'rateLimited';
  return BY_CODE[error.code] ?? 'other';
}

/**
 * Problems that mean the page is out of date (given elsewhere, the window closed): the page
 * loads the feedback again to show where things stand.
 */
export function isStaleProblem(problem: FeedbackProblem): boolean {
  return (
    problem === 'unavailable' ||
    problem === 'closed' ||
    problem === 'alreadyGiven' ||
    problem === 'editClosed'
  );
}

/** The fields the form shows an error under, from the API's field names. */
export type FeedbackField =
  'rating' | 'tags' | 'comment' | 'studyAgain' | 'reportUser' | 'reportReason' | 'reportDetails';

const FIELD_OF: Record<string, FeedbackField> = {
  rating: 'rating',
  tags: 'tags',
  comment: 'comment',
  studyAgain: 'studyAgain',
  'report.userId': 'reportUser',
  'report.reason': 'reportReason',
  'report.details': 'reportDetails',
  report: 'reportReason',
};

/** The fields a VALIDATION_FAILED answer names (`tags.2` counts as `tags`). */
export function fieldsWithErrors(error: unknown): FeedbackField[] {
  if (!isApiError(error)) return [];
  const fields = new Set<FeedbackField>();
  for (const { field } of error.fieldErrors) {
    const known = FIELD_OF[field] ?? FIELD_OF[field.split('.')[0] ?? ''];
    if (known) fields.add(known);
  }
  return [...fields];
}

/** The request reference to quote to support, when the API gave one. */
export function referenceOf(error: unknown): string | null {
  return isApiError(error) ? (error.requestId ?? null) : null;
}
