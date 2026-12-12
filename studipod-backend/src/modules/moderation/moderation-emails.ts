import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { formatEmailDate } from '../email/content/format';
import type { TemplateData } from '../email/content/template-definition';
import type { EmailTemplateKey } from '../email/content/template-registry';
import { EmailContentService } from '../email/email-content.service';
import { EmailService } from '../email/email.service';
import type { NoticeKind, ReportReason } from './moderation.constants';

export interface ModerationEmailPerson {
  readonly email: string;
  readonly firstName: string;
}

/** How a reason reads in an email sentence ("broke our community rules (harassment)"). */
export const REASON_LABELS: Record<ReportReason, string> = {
  harassment: 'harassment',
  offensive: 'offensive behaviour',
  spam: 'spam',
  fake: 'a fake profile',
  noShow: 'missed sessions',
  other: 'another community rule',
};

const NOTICE_TEMPLATES: Record<NoticeKind, EmailTemplateKey> = {
  warn: 'candidate.moderation-warning',
  restrict: 'candidate.moderation-restricted',
  suspend: 'candidate.moderation-suspended',
  block: 'candidate.moderation-blocked',
};

/** Moderation emails, sent in the background with links into this environment's webapp. */
@Injectable()
export class ModerationEmails {
  private readonly logger = new Logger(ModerationEmails.name);
  private readonly webappUrl: string;

  constructor(
    @Inject(appConfig.KEY) app: ConfigType<typeof appConfig>,
    private readonly content: EmailContentService,
    private readonly mailer: EmailService,
  ) {
    this.webappUrl = app.webappUrl.replace(/\/+$/, '');
  }

  /** The decision notice. Suspended and blocked people get a one-time appeal link instead. */
  decision(
    to: ModerationEmailPerson,
    notice: {
      kind: NoticeKind;
      reason: ReportReason;
      appealBy: Date;
      endsAt: Date | null;
      appealToken: string | null;
    },
  ): void {
    const link =
      notice.appealToken !== null
        ? `${this.webappUrl}/appeal?token=${encodeURIComponent(notice.appealToken)}`
        : `${this.webappUrl}/settings/account-standing`;
    this.send(NOTICE_TEMPLATES[notice.kind], to, {
      reasonLabel: REASON_LABELS[notice.reason],
      appealBy: formatEmailDate(notice.appealBy),
      until: notice.endsAt ? formatEmailDate(notice.endsAt) : '',
      link,
    });
  }

  reportReviewed(to: ModerationEmailPerson, actionTaken: boolean): void {
    this.send('candidate.report-reviewed', to, {
      outcome: actionTaken
        ? 'We found it broke our community rules and took action.'
        : 'We looked into it carefully and found no rule was broken this time.',
    });
  }

  appealAnswered(to: ModerationEmailPerson, changed: boolean): void {
    this.send('candidate.appeal-answered', to, {
      outcome: changed
        ? 'We looked again and changed our decision. Any limits on your account have been lifted.'
        : 'We looked again and kept our decision.',
    });
  }

  /** Tells another Super Admin that reported messages were opened. */
  messagesOpened(
    to: ModerationEmailPerson,
    details: { adminName: string; caseNumber: string; reason: string; until: Date },
  ): void {
    this.send('staff.messages-opened', to, {
      adminName: details.adminName,
      caseNumber: details.caseNumber,
      reason: details.reason,
      until: `${details.until.toISOString().slice(0, 16).replace('T', ' ')} UTC`,
    });
  }

  /** Rendering and sending failures are logged and never reach the request. */
  private send(key: EmailTemplateKey, to: ModerationEmailPerson, data: TemplateData): void {
    this.content
      .compose(key, to.email, { firstName: to.firstName, ...data })
      .then((rendered) => this.mailer.sendInBackground(rendered))
      .catch((error: unknown) => {
        this.logger.error(`A moderation email could not be prepared: ${String(error)}`);
      });
  }
}
