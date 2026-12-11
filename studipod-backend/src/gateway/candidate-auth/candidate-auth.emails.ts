import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { emailConfig } from '../../config/email.config';
import { EmailService, type EmailMessage } from '../../modules/email/email.service';
import { renderEmail } from '../../modules/email/render-email';
import type { EmailBrand } from '../../modules/email/templates/brand';
import { CANDIDATE_AUTH_RULES as RULES } from './candidate-auth.constants';
import {
  passwordChangedEmail,
  passwordResetEmail,
  verificationCodeEmail,
} from './emails/candidate-email-templates';

interface Person {
  readonly email: string;
  readonly firstName: string;
}

const MS_PER_HOUR = 60 * 60 * 1000;

/** Renders the candidate emails, with links into this environment's webapp (WEBAPP_URL). */
@Injectable()
export class CandidateAuthEmails {
  private readonly logger = new Logger(CandidateAuthEmails.name);
  private readonly brand: EmailBrand;
  private readonly webappUrl: string;

  constructor(
    @Inject(emailConfig.KEY) email: ConfigType<typeof emailConfig>,
    @Inject(appConfig.KEY) app: ConfigType<typeof appConfig>,
    private readonly mailer: EmailService,
  ) {
    this.brand = email.brand;
    this.webappUrl = app.webappUrl.replace(/\/+$/, '');
  }

  /**
   * Sends without delaying the response. Rendering and sending failures are logged and
   * never reach the request (an unhandled rejection would stop the process).
   */
  deliverLater(message: Promise<EmailMessage>): void {
    message
      .then((rendered) => this.mailer.sendInBackground(rendered))
      .catch((error: unknown) => {
        this.logger.error(`A candidate email could not be prepared: ${String(error)}`);
      });
  }

  verificationCode(to: Person, code: string): Promise<EmailMessage> {
    const hours = Math.round(RULES.verificationCodeTtlMs / MS_PER_HOUR);
    return renderEmail(
      to.email,
      verificationCodeEmail(this.brand, to, code, `${this.webappUrl}/verify-email`, hours),
    );
  }

  passwordReset(to: Person, token: string): Promise<EmailMessage> {
    const url = `${this.webappUrl}/reset-password?token=${encodeURIComponent(token)}`;
    return renderEmail(to.email, passwordResetEmail(this.brand, to, url, '10 minutes'));
  }

  passwordChanged(to: Person, at: Date, loggedOutEverywhere: boolean): Promise<EmailMessage> {
    return renderEmail(to.email, passwordChangedEmail(this.brand, to, at, loggedOutEverywhere));
  }
}
