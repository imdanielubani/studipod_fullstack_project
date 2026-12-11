import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { formatEmailDate } from '../email/content/format';
import type { TemplateData } from '../email/content/template-definition';
import type { EmailTemplateKey } from '../email/content/template-registry';
import { EmailContentService } from '../email/email-content.service';
import { EmailService } from '../email/email.service';

export interface AccountEmailPerson {
  readonly email: string;
  readonly firstName: string;
}

/** Sends the account emails in the background, with links into this environment's webapp. */
@Injectable()
export class AccountEmails {
  private readonly logger = new Logger(AccountEmails.name);
  private readonly logInUrl: string;

  constructor(
    @Inject(appConfig.KEY) app: ConfigType<typeof appConfig>,
    private readonly content: EmailContentService,
    private readonly mailer: EmailService,
  ) {
    this.logInUrl = `${app.webappUrl.replace(/\/+$/, '')}/login`;
  }

  deactivationRequested(to: AccountEmailPerson, answerBy: Date): void {
    this.send('candidate.deactivation-requested', to, { answerBy: formatEmailDate(answerBy) });
  }

  deactivationDeclined(to: AccountEmailPerson, message: string): void {
    this.send('candidate.deactivation-declined', to, { message });
  }

  accountClosed(to: AccountEmailPerson, eraseOn: Date): void {
    this.send('candidate.account-closed', to, {
      eraseOn: formatEmailDate(eraseOn),
      link: this.logInUrl,
    });
  }

  accountReopened(to: AccountEmailPerson): void {
    this.send('candidate.account-reopened', to, {});
  }

  accountReactivated(to: AccountEmailPerson): void {
    this.send('candidate.account-reactivated', to, { link: this.logInUrl });
  }

  accountBlocked(to: AccountEmailPerson): void {
    this.send('candidate.account-blocked', to, {});
  }

  accountUnblocked(to: AccountEmailPerson): void {
    this.send('candidate.account-unblocked', to, { link: this.logInUrl });
  }

  /** Rendering and sending failures are logged and never reach the request. */
  private send(key: EmailTemplateKey, to: AccountEmailPerson, data: TemplateData): void {
    this.content
      .compose(key, to.email, { firstName: to.firstName, ...data })
      .then((rendered) => this.mailer.sendInBackground(rendered))
      .catch((error: unknown) => {
        this.logger.error(`An account email could not be prepared: ${String(error)}`);
      });
  }
}
