import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { PrismaService } from '../../database/prisma.service';
import { UserStatus } from '../../database/prisma/generated/client';
import { EmailContentService } from '../email/email-content.service';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';

export interface RepliedTicket {
  readonly id: string;
  readonly number: number;
  readonly subject: string;
  readonly userId: string;
}

/**
 * Tells a candidate that support answered their ticket: an in-app notification
 * (`support.reply`) and the `candidate.support-reply` email with the reply quoted. Never
 * fails the administrator's request: problems are logged.
 */
@Injectable()
export class SupportNotices {
  private readonly logger = new Logger(SupportNotices.name);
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

  /** The webapp page of a ticket, as the notification and the email open it. */
  ticketLink(ticketId: string): string {
    return `${this.webappUrl}/help/contact/tickets/${ticketId}`;
  }

  async replied(ticket: RepliedTicket, reply: string): Promise<void> {
    try {
      const person = await this.prisma.user.findUnique({
        where: { id: ticket.userId },
        select: { email: true, firstName: true, status: true },
      });
      // Closed accounts hear nothing; everyone else gets the answer they asked for.
      if (!person || person.status === UserStatus.DEACTIVATED) return;
      await this.notifications.create(ticket.userId, 'support.reply', { ticketId: ticket.id });
      const rendered = await this.content.compose('candidate.support-reply', person.email, {
        firstName: person.firstName,
        ticketNumber: String(ticket.number),
        ticketSubject: ticket.subject,
        message: reply,
        link: this.ticketLink(ticket.id),
      });
      this.mailer.sendInBackground(rendered);
    } catch (error: unknown) {
      this.logger.error(
        `The candidate could not be told about a support reply: ${String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
