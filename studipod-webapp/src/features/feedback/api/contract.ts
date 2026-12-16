/**
 * Session feedback API (studipod-backend `/v1/sessions/:id/feedback`): after a completed
 * session each candidate can rate it once, within 7 days of its end, and change what they
 * gave for 24 hours. Ratings and comments are private: only the StudiPod team sees them, never
 * the partner. A report filed with the feedback goes to the moderation team, confidentially.
 * Every time is an ISO 8601 UTC string.
 */

/**
 * `open`: can give it now. `given`: already given. `closed`: the 7 days passed without it.
 * `unavailable`: the session wasn't completed, you didn't take part, or no one else did.
 */
export const FEEDBACK_STATUSES = ['open', 'given', 'closed', 'unavailable'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

/** What went well. */
export const POSITIVE_TAGS = [
  'wellPrepared',
  'clearExplanations',
  'goodQuestions',
  'encouraging',
  'focused',
  'onTime',
] as const;
/** What could be better. */
export const IMPROVE_TAGS = [
  'startedLate',
  'offTopic',
  'unprepared',
  'connectionProblems',
] as const;
export const FEEDBACK_TAGS = [...POSITIVE_TAGS, ...IMPROVE_TAGS] as const;
export type FeedbackTag = (typeof FEEDBACK_TAGS)[number];

/** The same reasons as reporting someone from Find partners. */
export const FEEDBACK_REPORT_REASONS = [
  'offensive',
  'harassment',
  'no-show',
  'fake',
  'spam',
  'other',
] as const;
export type FeedbackReportReason = (typeof FEEDBACK_REPORT_REASONS)[number];

export type FeedbackPartner = {
  id: string;
  fullName: string;
  firstName: string;
  initials: string;
  avatarUrl: string | null;
};

export type FeedbackSessionInfo = {
  id: string;
  title: string;
  subject: string;
  startsAt: string;
  endsAt: string;
  minutes: number;
};

export type GivenFeedback = {
  rating: number;
  tags: FeedbackTag[];
  comment: string | null;
  studyAgain: boolean | null;
  /** A report went to the StudiPod team with this feedback (only one is allowed). */
  reported: boolean;
  createdAt: string;
  updatedAt: string;
};

export type FeedbackOptions = {
  tags: FeedbackTag[];
  ratingMax: number;
  maxTags: number;
  commentMax: number;
  reportReasons: FeedbackReportReason[];
  reportDetailsMax: number;
};

export type FeedbackState = {
  sessionId: string;
  status: FeedbackStatus;
  canGive: boolean;
  canEdit: boolean;
  /** The session's end plus 7 days. */
  closesAt: string | null;
  /** When it was first given plus 24 hours; null until it's given. */
  editableUntil: string | null;
  session: FeedbackSessionInfo;
  /** The others who took part. */
  partners: FeedbackPartner[];
  feedback: GivenFeedback | null;
  options: FeedbackOptions;
};

export type FeedbackReportInput = {
  userId: string;
  reason: FeedbackReportReason;
  details?: string;
};

export type FeedbackInput = {
  rating: number;
  tags?: FeedbackTag[];
  /** Plain text, trimmed; the API refuses HTML tags. */
  comment?: string | null;
  studyAgain?: boolean | null;
  report?: FeedbackReportInput;
};

export interface FeedbackApi {
  get(sessionId: string): Promise<FeedbackState>;
  /** POST: gives feedback for the first time. */
  give(sessionId: string, input: FeedbackInput): Promise<FeedbackState>;
  /** PUT: changes it, within 24 hours of giving it. */
  edit(sessionId: string, input: FeedbackInput): Promise<FeedbackState>;
}

export const FEEDBACK_ERROR_CODES = {
  sessionNotFound: 'sessions.not_found',
  notFound: 'feedback.not_found',
  unavailable: 'feedback.unavailable',
  closed: 'feedback.closed',
  alreadyGiven: 'feedback.already_given',
  editClosed: 'feedback.edit_closed',
  alreadyReported: 'feedback.already_reported',
  /** Client only: a build without an API. */
  serviceUnavailable: 'feedback.service_unavailable',
} as const;

/** Feedback can be given for this many days after the session ends. */
export const FEEDBACK_WINDOW_DAYS = 7;
/** Feedback can be changed for this many hours after it's first given. */
export const FEEDBACK_EDIT_HOURS = 24;

/** The limits the API sends with every answer (used by the mock and sample). */
export const DEFAULT_FEEDBACK_OPTIONS: FeedbackOptions = {
  tags: [...FEEDBACK_TAGS],
  ratingMax: 5,
  maxTags: 5,
  commentMax: 1000,
  reportReasons: [...FEEDBACK_REPORT_REASONS],
  reportDetailsMax: 500,
};

/** Text that looks like an HTML tag ("<b>", "</p>"): the API refuses it in comments. */
export const HTML_TAG_PATTERN = /<\/?[a-z][^>]*>/i;
