import type { JobsOptions } from 'bullmq';

// The "feed-media" queue: work on uploaded feed videos. Payloads are keys and ids only.

export const FEED_MEDIA_QUEUE = 'feed-media';

export const FEED_MEDIA_JOBS = {
  /** Move a stored video's index (`moov`) in front of its media, without re-encoding. */
  fastStart: 'fast-start',
  /** Delete the copy a fast start replaced, once no link to it can still be in use. */
  removeReplaced: 'remove-replaced',
} as const;

export interface FastStartJob {
  /** The owner: every record that can hold the key belongs to them. */
  readonly ownerId: string;
  readonly fileKey: string;
}

export interface RemoveReplacedJob {
  readonly ownerId: string;
  readonly oldKey: string;
  readonly newKey: string;
  /** 1 for the first check; more when a record still pointed at the old copy. */
  readonly round: number;
}

export const fastStartJobId = (fileKey: string): string =>
  `${FEED_MEDIA_JOBS.fastStart}-${fileKey}`;

export const removeReplacedJobId = (job: RemoveReplacedJob): string =>
  `${FEED_MEDIA_JOBS.removeReplaced}-${job.oldKey}-${job.round}`;

/**
 * One video at a time: rewriting holds the whole file in memory (up to the 100 MB video
 * limit), so the worker never holds more than one.
 */
export const FEED_MEDIA_CONCURRENCY = 1;

const SECOND_MS = 1000;
const DAY_SECONDS = 86_400;

/** A few retries (storage hiccups); a video that still fails simply stays as it was. */
export const FEED_MEDIA_JOB_OPTIONS: JobsOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 15 * SECOND_MS },
  removeOnComplete: { count: 500 },
  removeOnFail: { age: 7 * DAY_SECONDS },
};

/** Extra time after the last link to the old copy expires, before it is deleted. */
export const REPLACED_GRACE_MS = 60 * SECOND_MS;
