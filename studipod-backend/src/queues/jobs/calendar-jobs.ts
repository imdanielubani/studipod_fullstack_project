import type { JobsOptions } from 'bullmq';

// The "calendar" queue: writing StudiPod sessions to connected Google Calendars and Outlook
// calendars. Payloads are ids only; tokens never leave the database.

export const CALENDAR_QUEUE = 'calendar';

export const CALENDAR_JOBS = {
  /** A session changed: add, update or remove it in each booked-in person's calendar. */
  syncSession: 'sync-session',
  /** A calendar was just connected: add the person's upcoming confirmed sessions. */
  backfill: 'backfill',
  /** Hourly: events of sessions that were deleted outright are removed. */
  sweep: 'sweep',
} as const;

export interface SyncSessionJob {
  readonly sessionId: string;
}

export interface BackfillJob {
  readonly connectionId: string;
}

export const CALENDAR_CONCURRENCY = 5;

const SECOND_MS = 1000;
const DAY_SECONDS = 86_400;

/**
 * Google and Microsoft have outages and rate limits: 6 tries, 30 seconds then doubling (about
 * 30 minutes in all). Every job reads the current state, so a late retry writes the latest.
 */
export const CALENDAR_JOB_OPTIONS: JobsOptions = {
  attempts: 6,
  backoff: { type: 'exponential', delay: 30 * SECOND_MS },
  removeOnComplete: { count: 1000 },
  removeOnFail: { age: 7 * DAY_SECONDS },
};

/** Hourly at :35 (UTC). */
export const CALENDAR_SWEEP_SCHEDULE = '35 * * * *';
