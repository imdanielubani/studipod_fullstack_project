import {
  HTML_TAG_PATTERN,
  type FeedbackInput,
  type FeedbackState,
  type FeedbackTag,
} from '../api/contract';
import type { FeedbackField } from '../lib/feedback-problems';
import type { Rating } from './rating-stars';
import { CLOSED_REPORT, type ReportDraft } from './report-problem';

/** What the form holds while the candidate fills it in. */
export type StudyAgainChoice = 'yes' | 'no' | 'skip';

export type FeedbackDraft = {
  rating: Rating | null;
  tags: FeedbackTag[];
  studyAgain: StudyAgainChoice;
  comment: string;
  report: ReportDraft;
};

/** Why a field can't be sent (the form words each one). */
export type DraftIssue =
  | 'ratingRequired'
  | 'tagsInvalid'
  | 'commentTooLong'
  | 'commentHtml'
  | 'studyAgainInvalid'
  | 'reportUserRequired'
  | 'reportReasonRequired'
  | 'reportDetailsTooLong';

export type DraftIssues = Partial<Record<FeedbackField, DraftIssue>>;

function asRating(value: number): Rating | null {
  return value >= 1 && value <= 5 && Number.isInteger(value) ? (value as Rating) : null;
}

/** An empty form, or the feedback already given (Edit). */
export function draftOf(state: FeedbackState): FeedbackDraft {
  const given = state.feedback;
  if (!given) {
    return { rating: null, tags: [], studyAgain: 'skip', comment: '', report: CLOSED_REPORT };
  }
  return {
    rating: asRating(given.rating),
    tags: [...given.tags],
    studyAgain: given.studyAgain === null ? 'skip' : given.studyAgain ? 'yes' : 'no',
    comment: given.comment ?? '',
    report: CLOSED_REPORT,
  };
}

/** The checks the API makes, so most mistakes show before sending. */
export function issuesOf(draft: FeedbackDraft, state: FeedbackState): DraftIssues {
  const issues: DraftIssues = {};
  const { options } = state;
  if (draft.rating === null) issues.rating = 'ratingRequired';
  if (draft.tags.length > options.maxTags) issues.tags = 'tagsInvalid';
  const comment = draft.comment.trim();
  if (comment.length > options.commentMax) issues.comment = 'commentTooLong';
  else if (HTML_TAG_PATTERN.test(comment)) issues.comment = 'commentHtml';
  const { report } = draft;
  if (report.isOpen) {
    if (state.partners.length > 1 && !report.userId) issues.reportUser = 'reportUserRequired';
    if (!report.reason) issues.reportReason = 'reportReasonRequired';
    if (report.details.trim().length > options.reportDetailsMax) {
      issues.reportDetails = 'reportDetailsTooLong';
    }
  }
  return issues;
}

/** The issue to show for a field the API refused. */
export function issueForApiField(field: FeedbackField, draft: FeedbackDraft): DraftIssue {
  switch (field) {
    case 'rating':
      return 'ratingRequired';
    case 'tags':
      return 'tagsInvalid';
    case 'comment':
      return HTML_TAG_PATTERN.test(draft.comment) ? 'commentHtml' : 'commentTooLong';
    case 'reportUser':
      return 'reportUserRequired';
    case 'reportReason':
      return 'reportReasonRequired';
    case 'reportDetails':
      return 'reportDetailsTooLong';
    case 'studyAgain':
      return 'studyAgainInvalid';
  }
}

/** The body for POST or PUT. Call only once `issuesOf` is empty. */
export function inputOf(draft: FeedbackDraft, state: FeedbackState): FeedbackInput {
  const comment = draft.comment.trim();
  const { report } = draft;
  const userId = report.userId ?? (state.partners.length === 1 ? state.partners[0]?.id : null);
  const details = report.details.trim();
  return {
    rating: draft.rating ?? 0,
    tags: draft.tags,
    comment: comment === '' ? null : comment,
    studyAgain: draft.studyAgain === 'skip' ? null : draft.studyAgain === 'yes',
    ...(report.isOpen && report.reason && userId
      ? { report: { userId, reason: report.reason, ...(details ? { details } : {}) } }
      : {}),
  };
}
