import { Injectable, Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { CalendarSyncService } from '../../modules/calendar/calendar-sync.service';
import { CALENDAR_JOBS, type BackfillJob, type SyncSessionJob } from '../jobs/calendar-jobs';

/**
 * What each "calendar" job does. A thrown error makes BullMQ try again with backoff (provider
 * outages, rate limits); everything is read fresh each time, so retries are safe.
 */
@Injectable()
export class CalendarProcessor {
  private readonly logger = new Logger(CalendarProcessor.name);

  constructor(private readonly sync: CalendarSyncService) {}

  async process(job: Job): Promise<unknown> {
    switch (job.name) {
      case CALENDAR_JOBS.syncSession:
        return this.sync.syncSession((job.data as SyncSessionJob).sessionId);
      case CALENDAR_JOBS.backfill:
        return this.sync.backfill((job.data as BackfillJob).connectionId);
      case CALENDAR_JOBS.sweep:
        return this.sync.sweep();
      default:
        this.logger.warn(`Unknown calendar job "${job.name}"`);
        return null;
    }
  }
}
