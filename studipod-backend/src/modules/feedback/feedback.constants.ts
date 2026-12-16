// Session feedback: the fixed tag list, limits, report reasons and error codes. Shared by the
// candidate routes, the admin routes and the worker ("Rate your session").

/** What went well (first six) and what could be better (last four). */
export const FEEDBACK_TAGS = [
  'wellPrepared',
  'clearExplanations',
  'goodQuestions',
  'encouraging',
  'focused',
  'onTime',
  'startedLate',
  'offTopic',
  'unprepared',
  'connectionProblems',
] as const;
export type FeedbackTag = (typeof FEEDBACK_TAGS)[number];

/** "Report a problem" reasons: the same as reporting someone from Find partners. */
export const FEEDBACK_REPORT_REASONS = [
  'offensive',
  'harassment',
  'no-show',
  'fake',
  'spam',
  'other',
] as const;
export type FeedbackReportReason = (typeof FEEDBACK_REPORT_REASONS)[number];

export const FEEDBACK_RULES = {
  ratingMin: 1,
  ratingMax: 5,
  maxTags: 5,
  commentMax: 1000,
  reportDetailsMax: 500,
  /** Feedback can be given until this many days after the session ends. */
  windowDays: 7,
  /** Feedback can be changed for this many hours after it is first given. */
  editHours: 24,
  /** "Rate your session" goes this long after the end. */
  askDelayMs: 15 * 60_000,
} as const;

export const FEEDBACK_STATUSES = ['open', 'given', 'closed', 'unavailable'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const FEEDBACK_ERROR_CODES = {
  notFound: 'feedback.not_found',
  unavailable: 'feedback.unavailable',
  closed: 'feedback.closed',
  alreadyGiven: 'feedback.already_given',
  editClosed: 'feedback.edit_closed',
  alreadyReported: 'feedback.already_reported',
} as const;

/** Rejects anything that looks like an HTML tag: comments are plain text only. */
export const HTML_TAG = /<\/?[a-z!][^>]*>/i;
