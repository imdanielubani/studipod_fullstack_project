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
  /** Hourly: delete Feed stories that ran out, with their files. */
  storySweep: 'feed-story-sweep',
  /** An administrator's announcement: one batch of people per job. */
  announcement: 'announcement',
  /** A scheduled announcement: starts sending at its time (a delayed job). */
  announcementStart: 'announcement-start',
  /** Every 5 minutes: starts scheduled announcements whose time passed (lost jobs, restarts). */
  announcementSweep: 'announcement-sweep',
  /** "Rate your session", 15 minutes after a session ends (a delayed job per person). */
  sessionFeedback: 'session-feedback',
  /** Hourly: finish setting up, exam countdown, availability, new people, weekly summary. */
  scheduledNotices: 'scheduled-notices',
  /** Daily: new exams in the Exam directory, per home country. */
  examDirectory: 'exam-directory',
  /** One person's daily or weekly study group digest email (queued by the hourly run). */
  groupDigest: 'group-digest',
  /** A StudiPod team resource: tells one batch of candidates with its exam per job. */
  resourceFanout: 'resource-fanout',
} as const;
export type NotificationJobName = (typeof NOTIFICATION_JOBS)[keyof typeof NOTIFICATION_JOBS];

/** Event notices run by the worker (see EventNotifications). */
export const EVENT_NOTICE_JOBS = {
  /** 2 minutes after the start (or a later join): "your partner is waiting in the room". */
  partnerWaiting: 'partner-waiting',
  /** Hourly: pending partner requests that expire within 24 hours remind their recipient. */
  requestExpirySweep: 'partner-request-expiry',
} as const;

/** Someone joined the session room; the others who haven't joined by then hear it. */
export interface PartnerWaitingJob {
  readonly sessionId: string;
  /** The person who joined. */
  readonly userId: string;
}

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

/** "Rate your session"; a session that moved (another end time) skips it. */
export interface SessionFeedbackJob {
  readonly sessionId: string;
  readonly userId: string;
  readonly endsAt: string;
}

/** Study group updates held for this person up to `until` go in one email. */
export interface GroupDigestJob {
  readonly userId: string;
  /** ISO time of the hourly run: updates held later wait for the next digest. */
  readonly until: string;
  /** Which digest it is, for the words ("today", "this week"). */
  readonly period: 'daily' | 'weekly' | 'instant';
}

/** One digest per person and run. */
export const groupDigestJobId = (job: GroupDigestJob): string =>
  `${NOTIFICATION_JOBS.groupDigest}:${job.userId}:${new Date(job.until).getTime()}`;

/** Only the request id: the worker reads everything else. */
export interface DataExportJob {
  readonly exportId: string;
}

/**
 * The queue refuses a custom id with ":" unless it has exactly three parts, so this one
 * (two parts) uses "-".
 */
export const dataExportJobId = (exportId: string): string =>
  `${NOTIFICATION_JOBS.dataExport}-${exportId}`;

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

/** One batch of the candidates told about a new StudiPod team resource. */
export interface ResourceFanoutJob {
  readonly resourceId: string;
  /** The last person of the previous batch (none for the first). */
  readonly after?: string;
}

export const resourceFanoutJobId = (job: ResourceFanoutJob): string =>
  `${NOTIFICATION_JOBS.resourceFanout}:${job.resourceId}:${job.after ?? 'start'}`;

export type EmptyJob = Record<string, never>;

/** The kinds of reminder scheduled per session and person; job id = `<kind>:<sessionId>:<userId>`. */
export const REMINDER_KINDS = [
  'session-reminder',
  'session-reminder-second',
  'room-open',
  'session-feedback',
  'partner-waiting',
] as const;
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
  /** Hourly: Feed stories that ran out, and their files. */
  storySweep: '25 * * * *',
  /** Every 5 minutes: scheduled announcements whose start job was lost. */
  announcementSweep: '*/5 * * * *',
  /** Hourly: partner requests that expire within 24 hours. */
  requestExpirySweep: '50 * * * *',
  /** Hourly: scheduled reminders and digests, each in the person's own morning. */
  scheduledNotices: '5 * * * *',
  /** Daily: new exams in the Exam directory. */
  examDirectory: '0 8 * * *',
} as const;

export const WORKER_CONCURRENCY = 10;
