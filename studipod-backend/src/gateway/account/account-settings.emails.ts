import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { maskEmail } from '../../modules/admin/users/admin-users-present';
import { formatUtc } from '../../modules/email/content/format';
import type { TemplateData } from '../../modules/email/content/template-definition';
import type { EmailTemplateKey } from '../../modules/email/content/template-registry';
import { EmailContentService } from '../../modules/email/email-content.service';
import { EmailService } from '../../modules/email/email.service';
import type { SignInProvider } from '../../integrations/sign-in-identity';

interface Person {
  readonly email: string;
  readonly firstName: string;
}

const PROVIDER_NAMES: Readonly<Record<SignInProvider, string>> = {
  google: 'Google',
  apple: 'Apple',
};

/**
 * The Settings emails (change email, Google or Apple connected), sent in the background.
 * Addresses and links are never logged.
 */
@Injectable()
export class AccountSettingsEmails {
  private readonly logger = new Logger(AccountSettingsEmails.name);
  private readonly webappUrl: string;

  constructor(
    @Inject(appConfig.KEY) app: ConfigType<typeof appConfig>,
    private readonly content: EmailContentService,
    private readonly mailer: EmailService,
  ) {
    this.webappUrl = app.webappUrl.replace(/\/+$/, '');
  }

  /** To the new address: the single-use link that finishes the change. */
  emailChangeConfirm(to: Person, newEmail: string, token: string, validFor: string): void {
    this.send('candidate.email-change-confirm', newEmail, {
      firstName: to.firstName,
      validFor,
      link: `${this.webappUrl}/confirm-email?token=${encodeURIComponent(token)}`,
    });
  }

  /** To the current address: the new one, partly hidden. */
  emailChangeNotice(to: Person, newEmail: string, at: Date): void {
    this.send('candidate.email-change-notice', to.email, {
      firstName: to.firstName,
      newEmail: maskEmail(newEmail),
      when: formatUtc(at),
    });
  }

  signInMethodAdded(to: Person, provider: SignInProvider, at: Date): void {
    this.send('candidate.sign-in-method-added', to.email, {
      firstName: to.firstName,
      provider: PROVIDER_NAMES[provider],
      when: formatUtc(at),
    });
  }

  private send(key: EmailTemplateKey, address: string, data: TemplateData): void {
    this.content
      .compose(key, address, data)
      .then((message) => this.mailer.sendInBackground(message))
      .catch((error: unknown) => {
        this.logger.error(`The ${key} email could not be prepared: ${String(error)}`);
      });
  }
}
