import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { formatUtc } from '../../modules/email/content/format';
import { EmailContentService } from '../../modules/email/email-content.service';
import { EmailService, type EmailMessage } from '../../modules/email/email.service';
import { CANDIDATE_AUTH_RULES as RULES } from './candidate-auth.constants';

interface Person {
  readonly email: string;
  readonly firstName: string;
}

interface VerifiedPerson extends Person {
  readonly onboardingCompletedAt: Date | null;
}

/** The first reminder (about a day after sign-up) or the final one (about 3 days after). */
export type VerificationReminder = 'first' | 'final';

const MS_PER_HOUR = 60 * 60 * 1000;

/** Renders the candidate emails, with links into this environment's webapp (WEBAPP_URL). */
@Injectable()
export class CandidateAuthEmails {
  private readonly logger = new Logger(CandidateAuthEmails.name);
  private readonly webappUrl: string;

  constructor(
    @Inject(appConfig.KEY) app: ConfigType<typeof appConfig>,
    private readonly content: EmailContentService,
    private readonly mailer: EmailService,
  ) {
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
    return this.content.compose('candidate.verify-email', to.email, this.codeData(to, code));
  }

  verificationReminder(
    to: Person,
    code: string,
    which: VerificationReminder,
  ): Promise<EmailMessage> {
    return this.content.compose('candidate.verify-email-reminder', to.email, {
      ...this.codeData(to, code),
      which,
    });
  }

  /** "Your email is verified": the button opens set-up while it isn't finished, else Home. */
  accountVerified(to: VerifiedPerson): Promise<EmailMessage> {
    const finished = to.onboardingCompletedAt !== null;
    return this.content.compose('candidate.account-verified', to.email, {
      firstName: to.firstName,
      email: to.email,
      setUp: finished ? 'finished' : 'unfinished',
      link: `${this.webappUrl}/${finished ? 'home' : 'onboarding'}`,
    });
  }

  passwordReset(to: Person, token: string): Promise<EmailMessage> {
    return this.content.compose('candidate.password-reset', to.email, {
      firstName: to.firstName,
      validFor: '10 minutes',
      link: `${this.webappUrl}/reset-password?token=${encodeURIComponent(token)}`,
    });
  }

  passwordChanged(to: Person, at: Date, loggedOutEverywhere: boolean): Promise<EmailMessage> {
    return this.content.compose('candidate.password-changed', to.email, {
      firstName: to.firstName,
      when: formatUtc(at),
      scope: loggedOutEverywhere ? 'everywhere' : 'stayed',
    });
  }

  /** Changed in Settings: this device stays logged in, every other one was logged out. */
  passwordChangedInSettings(to: Person, at: Date): Promise<EmailMessage> {
    return this.content.compose('candidate.password-changed', to.email, {
      firstName: to.firstName,
      when: formatUtc(at),
      scope: 'others',
    });
  }

  private codeData(to: Person, code: string): Record<string, string> {
    return {
      firstName: to.firstName,
      code,
      hours: String(Math.round(RULES.verificationCodeTtlMs / MS_PER_HOUR)),
      link: `${this.webappUrl}/verify-email`,
    };
  }
}
