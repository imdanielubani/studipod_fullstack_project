import type { JobsOptions } from 'bullmq';
import type { NotificationChannel } from '../../modules/notifications/notifications.constants';

// The "notifications" queue: job names, payloads (ids only, never content) and options.

export const NOTIFICATIONS_QUEUE = 'notifications';

export const NOTIFICATION_JOBS = {
  deliver: 'deliver',
  messageEmail: 'message-email',
  sessionReminder: 'session-reminder',
  roomOpen: 'room-open',
  purge: 'purge',
  comeBack: 'come-back',
  examDay: 'exam-day',
  verifyReminders: 'verify-reminders',
  /** Settings › Download your data: build one requested file. */
  dataExport: 'data-export',
  /** Hourly: build lost requests and delete files whose 7 days are up. */
  dataExportSweep: 'data-export-sweep',
  /** An administrator's announcement: one batch of people per job. */
  announcement: 'announcement',
  /** A scheduled announcement: starts sending at its time (a delayed job). */
  announcementStart: 'announcement-start',
  /** Every 5 minutes: starts scheduled announcements whose time passed (lost jobs, restarts). */
  announcementSweep: 'announcement-sweep',
} as const;
export type NotificationJobName = (typeof NOTIFICATION_JOBS)[keyof typeof NOTIFICATION_JOBS];

/** Ids that explain why a message is sent, for example { sessionId, actorId }. */
export type JobRef = Readonly<Record<string, string>>;

export interface DeliverJob {
  readonly notificationKey: string;
  readonly userId: string;
  readonly ref: JobRef;
  /** Only these channels (default: every channel of the message except in-app). */
  readonly channels?: readonly NotificationChannel[];
  /** The delivery row to update (send again, or a push held back by quiet hours). */
  readonly deliveryId?: string;
}

export interface MessageEmailJob {
  readonly userId: string;
  readonly conversationId: string;
}

export interface SessionReminderJob {
  readonly sessionId: string;
  readonly userId: string;
  readonly which: 'first' | 'second';
  /** The start time the reminder was planned for; a moved session skips it. */
  readonly startsAt: string;
}

export interface RoomOpenJob {
  readonly sessionId: string;
  readonly userId: string;
  readonly startsAt: string;
}

/** Only the request id: the worker reads everything else. */
export interface DataExportJob {
  readonly exportId: string;
}

export const dataExportJobId = (exportId: string): string =>
  `${NOTIFICATION_JOBS.dataExport}:${exportId}`;

/** One batch of an announcement; the worker reads where it stopped from the row. */
export interface AnnouncementJob {
  readonly announcementId: string;
  /** The last person of the previous batch (none for the first), for the job id. */
  readonly after?: string;
}

export const announcementJobId = (job: AnnouncementJob): string =>
  `${NOTIFICATION_JOBS.announcement}:${job.announcementId}:${job.after ?? 'start'}`;

/** Start a scheduled announcement; the worker checks it is still scheduled and due. */
export interface AnnouncementStartJob {
  readonly announcementId: string;
}

/** One start job per announcement and time, so a postponed start gets its own job. */
export const announcementStartJobId = (announcementId: string, at: Date): string =>
  `${NOTIFICATION_JOBS.announcementStart}:${announcementId}:${at.getTime()}`;

export type EmptyJob = Record<string, never>;

/** The kinds of reminder scheduled per session and person; job id = `<kind>:<sessionId>:<userId>`. */
export const REMINDER_KINDS = ['session-reminder', 'session-reminder-second', 'room-open'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

export const reminderJobId = (kind: ReminderKind, sessionId: string, userId: string): string =>
  `${kind}:${sessionId}:${userId}`;

export const messageEmailJobId = (conversationId: string, userId: string): string =>
  `${NOTIFICATION_JOBS.messageEmail}:${conversationId}:${userId}`;

const SECOND_MS = 1000;
const DAY_SECONDS = 86_400;

/** Retries with exponential backoff from 10 seconds; finished jobs are trimmed. */
export const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 10 * SECOND_MS },
  removeOnComplete: { count: 1000 },
  removeOnFail: { age: 7 * DAY_SECONDS },
};

/** Jobs with a fixed id are removed when done, so the same id can be planned again. */
export const ONE_OFF_JOB_OPTIONS: JobsOptions = {
  ...DEFAULT_JOB_OPTIONS,
  removeOnComplete: true,
};

/** Repeatable housekeeping (UTC). */
export const SCHEDULES = {
  purge: '0 3 * * *',
  comeBack: '0 9 * * *',
  examDay: '0 6 * * *',
  /** Hourly: reminders to verify an email, about 24 hours and 3 days after sign-up. */
  verifyReminders: '20 * * * *',
  /** Hourly: Download your data files that were lost or have run out. */
  dataExportSweep: '40 * * * *',
  /** Every 5 minutes: scheduled announcements whose start job was lost. */
  announcementSweep: '*/5 * * * *',
} as const;

export const WORKER_CONCURRENCY = 10;
