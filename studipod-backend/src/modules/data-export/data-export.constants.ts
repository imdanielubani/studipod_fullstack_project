// Settings › Download your data: the file the worker builds for a candidate.

const MINUTE_MS = 60_000;
const DAY_SECONDS = 86_400;

export const DATA_EXPORT_RULES = {
  /** The emailed link and the file last 7 days (the most an S3 signed link allows). */
  linkTtlSeconds: 7 * DAY_SECONDS,
  /** A request still waiting after this was lost by the queue: the sweep builds it. */
  staleAfterMs: 15 * MINUTE_MS,
  /** Requests handled per sweep run. */
  sweepBatchSize: 20,
  /** Object keys are random so they never carry the person's details. */
  keyPrefix: 'data-exports/',
  /** No zip library in the backend: the file is plain JSON. */
  fileName: 'studipod-data.json',
  contentType: 'application/json',
  formatVersion: 1,
} as const;

export const DATA_EXPORT_AUDIT = {
  ready: 'candidate.account.data_export_ready',
  failed: 'candidate.account.data_export_failed',
} as const;
