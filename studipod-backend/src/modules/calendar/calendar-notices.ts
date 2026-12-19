import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { PrismaService } from '../../database/prisma.service';
import { UserStatus } from '../../database/prisma/generated/client';
import { EmailContentService } from '../email/email-content.service';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CALENDAR_NAMES, type CalendarProviderName } from './calendar.constants';

/**
 * Tells a candidate their calendar stopped syncing: the in-app `calendar.sync-stopped` and the
 * `candidate.calendar-sync-stopped` email, pointing at Settings › Connected accounts. Never
 * throws: problems are logged.
 */
@Injectable()
export class CalendarNotices {
  private readonly logger = new Logger(CalendarNotices.name);
  private readonly webappUrl: string;

  constructor(
    @Inject(appConfig.KEY) app: ConfigType<typeof appConfig>,
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly content: EmailContentService,
    private readonly mailer: EmailService,
  ) {
    this.webappUrl = app.webappUrl.replace(/\/+$/, '');
  }

  async syncStopped(userId: string, provider: CalendarProviderName): Promise<void> {
    try {
      const person = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true, firstName: true, status: true },
      });
      if (person?.status !== UserStatus.ACTIVE) return;
      await this.notifications.create(userId, 'calendar.sync-stopped', { provider });
      const rendered = await this.content.compose('candidate.calendar-sync-stopped', person.email, {
        firstName: person.firstName,
        calendarName: CALENDAR_NAMES[provider],
        link: `${this.webappUrl}/settings/connected-accounts`,
      });
      this.mailer.sendInBackground(rendered);
    } catch (error: unknown) {
      this.logger.error(
        `The candidate could not be told their calendar stopped syncing: ${String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
