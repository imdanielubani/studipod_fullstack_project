// Rules for what candidates share in the Feed (webapp). The numbers match the composer in
// the webapp; keep them in step with it.

const MB = 1024 * 1024;
const HOUR_MS = 60 * 60 * 1000;

export const FEED_CANDIDATE_RULES = {
  /** Posts and reels leave the feed, Reels and Partner reels this long after going live. */
  feedLifetimeMs: 24 * HOUR_MS,
  captionMax: 2000,
  altMax: 250,
  commentMax: 2000,
  /** Photos and videos in one post. */
  maxMedia: 10,
  /** Exams one post can be shared with. */
  maxExams: 10,
  photoMaxBytes: 50 * MB,
  videoMaxBytes: 100 * MB,
  posterMaxBytes: 2 * MB,
  reelMinSeconds: 1,
  reelMaxSeconds: 90,
  /** Videos inside a post. */
  postVideoMaxSeconds: 10 * 60,
  /** Photos are re-saved to fit inside this many pixels a side, without camera details. */
  maxImageSide: 2160,
  posterMaxSide: 1080,
  imageQuality: 85,
  /** Refuses decompression bombs before decoding. */
  maxInputPixels: 40_000_000,
  imageFormats: ['jpeg', 'png', 'webp'] as const,
  /** Uploads not used in a post within this long are deleted. */
  uploadLifetimeMs: 24 * HOUR_MS,
  /** Videos sent straight to storage: how long the presigned PUT link works. */
  directUploadLinkSeconds: 15 * 60,
  /** Direct uploads not finished within this long are deleted with their object. */
  directUploadLifetimeMs: 2 * HOUR_MS,
  /** Direct uploads a candidate can have started and not finished at once. */
  directUploadMaxOpen: 10,
  /** Video types the browser can send straight to storage, and the key extension of each. */
  directVideoTypes: { 'video/mp4': 'mp4', 'video/quicktime': 'mov' } as const,
  pageSize: 10,
  maxPageSize: 30,
  commentsPageSize: 20,
  likersPageSize: 20,
  /** Comments shown under a post in the feed. */
  previewComments: 2,
  fileNameMax: 120,
  reportNoteMax: 500,
} as const;

export const FEED_ASPECTS = ['original', '1:1', '4:5', '16:9'] as const;
export type FeedAspect = (typeof FEED_ASPECTS)[number];

export const FEED_AUDIENCES = ['exam', 'partners', 'everyone'] as const;
export type FeedAudienceName = (typeof FEED_AUDIENCES)[number];

/** Report reasons, with the words administrators read in admin Feed. */
export const FEED_REPORT_REASONS = {
  patient: 'Patient details or other private information',
  liveExam: 'Sharing questions from a live exam',
  harassment: 'Harassment or bullying',
  spam: 'Spam or advertising',
  falseInfo: 'False or harmful information',
  other: 'Something else',
} as const;
export type FeedReportReason = keyof typeof FEED_REPORT_REASONS;
export const POST_REPORT_REASONS = [
  'patient',
  'liveExam',
  'harassment',
  'spam',
  'falseInfo',
  'other',
] as const satisfies readonly FeedReportReason[];
export const COMMENT_REPORT_REASONS = [
  'patient',
  'liveExam',
  'harassment',
  'spam',
  'other',
] as const satisfies readonly FeedReportReason[];
/** A profile collection's title: 1 to this many characters. */
export const FEED_COLLECTION_TITLE_MAX = 40;

/** A collection title as saved: spaces at either end dropped, runs of spaces made one. */
export function normaliseCollectionTitle(title: string): string {
  return title.trim().replace(/\s+/g, ' ');
}

/** A profile collection is reported for its title: the reasons a few words can break. */
export const COLLECTION_REPORT_REASONS = [
  'patient',
  'liveExam',
  'harassment',
  'spam',
  'other',
] as const satisfies readonly FeedReportReason[];

/**
 * Stories: one photo or short video shared with study partners for 24 hours. Kept in step
 * with the story composer and viewer in the webapp.
 */
export const FEED_STORY_RULES = {
  /** A story shows this long after it is shared. */
  lifetimeMs: 24 * HOUR_MS,
  /** Optional words over the photo or video. */
  textMax: 200,
  /** Videos in a story: up to this long. */
  videoMaxSeconds: 60,
  /** Stories one candidate can share in any 24 hours. */
  maxPerDay: 30,
  /** A story with reports waiting is kept this long after it runs out, for admin Feed. */
  reportedKeepMs: 7 * 24 * HOUR_MS,
  viewersPageSize: 50,
  /** Stories read for the tray at most (owners with many stories still show once). */
  trayMaxStories: 2000,
  /** Expired stories the hourly sweep deletes in one go. */
  sweepBatch: 200,
} as const;

/** A story is reported like a post. */
export const STORY_REPORT_REASONS = POST_REPORT_REASONS;

export const FEED_CANDIDATE_ERROR_CODES = {
  notFound: 'feed.not_found',
  emailNotVerified: 'feed.email_not_verified',
  postingPaused: 'feed.posting_paused',
  commentsOff: 'feed.comments_off',
  notAllowed: 'feed.not_allowed',
  filesUnavailable: 'feed.files_unavailable',
  fileMissing: 'feed.file_missing',
  fileTooLarge: 'feed.file_too_large',
  fileUnsupported: 'feed.file_unsupported',
  videoTooLong: 'feed.video_too_long',
  uploadNotFound: 'feed.upload_not_found',
  tooManyUploads: 'feed.too_many_uploads',
  alreadyReported: 'feed.already_reported',
  tooManyStories: 'feed.too_many_stories',
} as const;
