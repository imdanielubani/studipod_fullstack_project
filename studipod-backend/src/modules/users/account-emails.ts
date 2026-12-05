import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { emailConfig } from '../../config/email.config';
import type { BuiltEmail } from '../email/render-email';
import { EmailService } from '../email/email.service';
import { renderEmail } from '../email/render-email';
import type { EmailBrand } from '../email/templates/brand';
import {
  accountBlockedEmail,
  accountClosedEmail,
  accountReactivatedEmail,
  accountReopenedEmail,
  accountUnblockedEmail,
  deactivationDeclinedEmail,
  deactivationRequestedEmail,
  type AccountEmailPerson,
} from './emails/account-email-templates';

/** Sends the account emails in the background, with links into this environment's webapp. */
@Injectable()
export class AccountEmails {
  private readonly logger = new Logger(AccountEmails.name);
  private readonly brand: EmailBrand;
  private readonly logInUrl: string;

  constructor(
    @Inject(emailConfig.KEY) email: ConfigType<typeof emailConfig>,
    @Inject(appConfig.KEY) app: ConfigType<typeof appConfig>,
    private readonly mailer: EmailService,
  ) {
    this.brand = email.brand;
    this.logInUrl = `${app.webappUrl.replace(/\/+$/, '')}/login`;
  }

  deactivationRequested(to: AccountEmailPerson, answerBy: Date): void {
    this.send(to, deactivationRequestedEmail(this.brand, to, answerBy));
  }

  deactivationDeclined(to: AccountEmailPerson, message: string): void {
    this.send(to, deactivationDeclinedEmail(this.brand, to, message));
  }

  accountClosed(to: AccountEmailPerson, eraseOn: Date): void {
    this.send(to, accountClosedEmail(this.brand, to, eraseOn, this.logInUrl));
  }

  accountReopened(to: AccountEmailPerson): void {
    this.send(to, accountReopenedEmail(this.brand, to));
  }

  accountReactivated(to: AccountEmailPerson): void {
    this.send(to, accountReactivatedEmail(this.brand, to, this.logInUrl));
  }

  accountBlocked(to: AccountEmailPerson): void {
    this.send(to, accountBlockedEmail(this.brand, to));
  }

  accountUnblocked(to: AccountEmailPerson): void {
    this.send(to, accountUnblockedEmail(this.brand, to, this.logInUrl));
  }

  /** Rendering and sending failures are logged and never reach the request. */
  private send(to: AccountEmailPerson, built: BuiltEmail): void {
    renderEmail(to.email, built)
      .then((rendered) => this.mailer.sendInBackground(rendered))
      .catch((error: unknown) => {
        this.logger.error(`An account email could not be prepared: ${String(error)}`);
      });
  }
}
