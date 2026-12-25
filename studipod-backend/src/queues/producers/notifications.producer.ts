import {
  Global,
  Inject,
  Injectable,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Queue, type JobsOptions } from 'bullmq';
import { Redis } from 'ioredis';
import { redisConfig } from '../../config/redis.config';
import { attachConnectionLogging } from '../../shared/redis/redis.module';
import {
  DEFAULT_JOB_OPTIONS,
  EVENT_NOTICE_JOBS,
  NOTIFICATION_JOBS,
  NOTIFICATIONS_QUEUE,
  ONE_OFF_JOB_OPTIONS,
  REMINDER_KINDS,
  announcementJobId,
  announcementStartJobId,
  messageEmailJobId,
  dataExportJobId,
  groupDigestJobId,
  reminderJobId,
  resourceFanoutJobId,
  type AnnouncementJob,
  type AnnouncementStartJob,
  type DataExportJob,
  type DeliverJob,
  type GroupDigestJob,
  type MessageEmailJob,
  type PartnerWaitingJob,
  type ResourceFanoutJob,
  type RoomOpenJob,
  type SessionFeedbackJob,
  type SessionReminderJob,
} from '../jobs/notification-jobs';

/** The calls the producer makes on a BullMQ queue (a fake in unit tests). */
export interface JobQueue {
  add(name: string, data: unknown, options?: JobsOptions): Promise<unknown>;
  remove(jobId: string): Promise<unknown>;
  close(): Promise<void>;
}

export const NOTIFICATIONS_JOB_QUEUE = Symbol('NOTIFICATIONS_JOB_QUEUE');

/** How long to wait for Valkey before giving up on an enqueue. */
const ENQUEUE_TIMEOUT_MS = 3000;

/**
 * Puts notification work on the "notifications" queue for the worker. Used by the API and
 * the worker itself. Enqueueing never fails the caller: problems are logged.
 */
@Injectable()
export class NotificationsProducer {
  private readonly logger = new Logger(NotificationsProducer.name);

  constructor(@Inject(NOTIFICATIONS_JOB_QUEUE) private readonly queue: JobQueue) {}

  deliver(job: DeliverJob, options: JobsOptions = {}): Promise<boolean> {
    return this.add(NOTIFICATION_JOBS.deliver, job, { ...DEFAULT_JOB_OPTIONS, ...options });
  }

  /** The unread-message email, 15 minutes later; one per conversation and person at a time. */
  messageEmail(job: MessageEmailJob, delayMs: number): Promise<boolean> {
    return this.add(NOTIFICATION_JOBS.messageEmail, job, {
      ...ONE_OFF_JOB_OPTIONS,
      delay: delayMs,
      jobId: messageEmailJobId(job.conversationId, job.userId),
    });
  }

  sessionReminder(job: SessionReminderJob, at: Date, now: Date): Promise<boolean> {
    const kind = job.which === 'first' ? 'session-reminder' : 'session-reminder-second';
    return this.add(NOTIFICATION_JOBS.sessionReminder, job, {
      ...ONE_OFF_JOB_OPTIONS,
      delay: Math.max(0, at.getTime() - now.getTime()),
      jobId: reminderJobId(kind, job.sessionId, job.userId),
    });
  }

  roomOpen(job: RoomOpenJob, at: Date, now: Date): Promise<boolean> {
    return this.add(NOTIFICATION_JOBS.roomOpen, job, {
      ...ONE_OFF_JOB_OPTIONS,
      delay: Math.max(0, at.getTime() - now.getTime()),
      jobId: reminderJobId('room-open', job.sessionId, job.userId),
    });
  }

  /** "Rate your session" at `at` (15 minutes after the end); one per session and person. */
  sessionFeedback(job: SessionFeedbackJob, at: Date, now: Date): Promise<boolean> {
    return this.add(NOTIFICATION_JOBS.sessionFeedback, job, {
      ...ONE_OFF_JOB_OPTIONS,
      delay: Math.max(0, at.getTime() - now.getTime()),
      jobId: reminderJobId('session-feedback', job.sessionId, job.userId),
    });
  }

  /** "Your partner is waiting" check at `at`; one per session and person who joined. */
  partnerWaiting(job: PartnerWaitingJob, at: Date, now: Date): Promise<boolean> {
    return this.add(EVENT_NOTICE_JOBS.partnerWaiting, job, {
      ...ONE_OFF_JOB_OPTIONS,
      delay: Math.max(0, at.getTime() - now.getTime()),
      jobId: reminderJobId('partner-waiting', job.sessionId, job.userId),
    });
  }

  /** One person's study group digest email now (one job per person and run). */
  groupDigest(job: GroupDigestJob): Promise<boolean> {
    return this.add(NOTIFICATION_JOBS.groupDigest, job, {
      ...ONE_OFF_JOB_OPTIONS,
      jobId: groupDigestJobId(job),
    });
  }

  /** Settings › Download your data: build the file now (one job per request). */
  dataExport(job: DataExportJob): Promise<boolean> {
    return this.add(NOTIFICATION_JOBS.dataExport, job, {
      ...ONE_OFF_JOB_OPTIONS,
      jobId: dataExportJobId(job.exportId),
    });
  }

  /** The next batch of an announcement (one job per batch, so a retry never repeats one). */
  announcement(job: AnnouncementJob): Promise<boolean> {
    return this.add(NOTIFICATION_JOBS.announcement, job, {
      ...ONE_OFF_JOB_OPTIONS,
      jobId: announcementJobId(job),
    });
  }

  /** The next batch of candidates to tell about a StudiPod team resource (one job per batch). */
  resourceFanout(job: ResourceFanoutJob): Promise<boolean> {
    return this.add(NOTIFICATION_JOBS.resourceFanout, job, {
      ...ONE_OFF_JOB_OPTIONS,
      jobId: resourceFanoutJobId(job),
    });
  }

  /** A scheduled announcement: the worker starts it at `at` (at once when that has passed). */
  announcementStart(job: AnnouncementStartJob, at: Date, now: Date): Promise<boolean> {
    return this.add(NOTIFICATION_JOBS.announcementStart, job, {
      ...ONE_OFF_JOB_OPTIONS,
      delay: Math.max(0, at.getTime() - now.getTime()),
      jobId: announcementStartJobId(job.announcementId, at),
    });
  }

  /** Takes back a cancelled announcement's start (the worker skips it anyway). */
  async cancelAnnouncementStart(announcementId: string, at: Date): Promise<void> {
    await this.safely('remove announcement start', () =>
      this.queue.remove(announcementStartJobId(announcementId, at)),
    );
  }

  /** Takes back every reminder planned for these people in a session. */
  async cancelReminders(sessionId: string, userIds: readonly string[]): Promise<void> {
    for (const userId of userIds) {
      for (const kind of REMINDER_KINDS) {
        await this.safely(`remove ${kind}`, () =>
          this.queue.remove(reminderJobId(kind, sessionId, userId)),
        );
      }
    }
  }

  private add(name: string, data: unknown, options: JobsOptions): Promise<boolean> {
    return this.safely(name, () => this.queue.add(name, data, options));
  }

  private async safely(label: string, work: () => Promise<unknown>): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        work(),
        new Promise((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error('timed out')), ENQUEUE_TIMEOUT_MS);
        }),
      ]);
      return true;
    } catch (error: unknown) {
      this.logger.error(`Notification job "${label}" could not be queued: ${String(error)}`);
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** A BullMQ queue whose connection fails fast while Valkey is down (no offline queue). */
export function createNotificationsQueue(config: ConfigType<typeof redisConfig>): JobQueue {
  const connection = new Redis(config.url, {
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
  });
  attachConnectionLogging(connection);
  const queue = new Queue(NOTIFICATIONS_QUEUE, { connection, prefix: config.queuePrefix });
  queue.on('error', () => undefined);
  return {
    add: (name, data, options) => queue.add(name, data, options),
    remove: (jobId) => queue.remove(jobId),
    close: async () => {
      await queue.close();
      await connection.quit().catch(() => undefined);
    },
  };
}

/** Provides NotificationsProducer to the API and the worker. */
@Global()
@Module({
  providers: [
    {
      provide: NOTIFICATIONS_JOB_QUEUE,
      inject: [redisConfig.KEY],
      useFactory: createNotificationsQueue,
    },
    NotificationsProducer,
  ],
  exports: [NotificationsProducer, NOTIFICATIONS_JOB_QUEUE],
})
export class QueuesModule implements OnApplicationShutdown {
  constructor(@Inject(NOTIFICATIONS_JOB_QUEUE) private readonly queue: JobQueue) {}

  async onApplicationShutdown(): Promise<void> {
    await this.queue.close();
  }
}
