import { Injectable, Logger } from '@nestjs/common';
import { DigestNoticesService } from './digest-notices.service';
import { GroupDigestService } from './group-digest.service';
import { NotificationSettingsStore } from './notification-settings.store';
import type { ReminderRules } from './reminder-rules';
import { SetupRemindersService } from './setup-reminders.service';

type Run = (rules: ReminderRules, now: Date) => Promise<number>;

/**
 * The worker's entry to scheduled reminders and digests. Hourly: finish setting up, the
 * exam countdown, the availability nudge, new people on your exam and the weekly summary
 * (each in the person's own morning), and study group digest emails due at 08:00 local time
 * (queued one job per person). Daily: new exams in the Exam directory. One rule
 * failing never stops the others; each reports how many it sent (-1 when it failed).
 */
@Injectable()
export class ScheduledNoticesService {
  private readonly logger = new Logger(ScheduledNoticesService.name);

  constructor(
    private readonly settings: NotificationSettingsStore,
    private readonly setup: SetupRemindersService,
    private readonly digests: DigestNoticesService,
    private readonly groupDigests: GroupDigestService,
  ) {}

  runHourly(now: Date = new Date()): Promise<Record<string, number>> {
    return this.runAll(now, {
      finishSetup: (rules, at) => this.setup.finishSetup(rules, at),
      examCountdown: (rules, at) => this.setup.examCountdown(rules, at),
      availabilityNudge: (rules, at) => this.setup.availabilityNudge(rules, at),
      newPeople: (rules, at) => this.digests.newPeople(rules, at),
      weeklySummary: (rules, at) => this.digests.weeklySummary(rules, at),
      // Study group digests the people who chose one get at 08:00 their time.
      groupDigests: (_rules, at) => this.groupDigests.queueDue(at),
    });
  }

  runDaily(now: Date = new Date()): Promise<Record<string, number>> {
    return this.runAll(now, { newExams: (rules, at) => this.digests.newExams(rules, at) });
  }

  private async runAll(now: Date, runs: Record<string, Run>): Promise<Record<string, number>> {
    const rules = await this.settings.rules();
    const results: Record<string, number> = {};
    for (const [name, run] of Object.entries(runs)) {
      try {
        results[name] = await run(rules, now);
      } catch (error: unknown) {
        results[name] = -1;
        this.logger.error(`Scheduled notices "${name}" stopped: ${String(error)}`);
      }
    }
    return results;
  }
}
