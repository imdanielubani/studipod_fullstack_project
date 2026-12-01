import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { emailConfig } from '../../../config/email.config';
import type { EmailMessage } from '../../email/email.service';
import { renderEmail } from '../../email/render-email';
import type { EmailBrand } from '../../email/templates/brand';
import {
  accessRequestAlertEmail,
  accountLockedAlertEmail,
  passwordChangedEmail,
  passwordLinkEmail,
  signInCodeEmail,
  signInReportedAlertEmail,
} from './emails/admin-email-templates';

interface Person {
  readonly email: string;
  readonly firstName: string;
}

/** Renders the StudiPod Admin emails with this environment's brand settings. */
@Injectable()
export class AdminAuthEmails {
  private readonly brand: EmailBrand;

  constructor(@Inject(emailConfig.KEY) email: ConfigType<typeof emailConfig>) {
    this.brand = email.brand;
  }

  signInCode(to: Person, code: string, validMinutes: number): Promise<EmailMessage> {
    return renderEmail(to.email, signInCodeEmail(this.brand, to, code, validMinutes));
  }

  passwordLink(
    to: Person,
    url: string,
    kind: 'reset' | 'setup',
    validFor: string,
  ): Promise<EmailMessage> {
    return renderEmail(to.email, passwordLinkEmail(this.brand, to, url, kind, validFor));
  }

  passwordChanged(
    to: Person,
    at: Date,
    signedOut: 'everywhere' | 'other-devices' = 'everywhere',
  ): Promise<EmailMessage> {
    return renderEmail(to.email, passwordChangedEmail(this.brand, to, at, signedOut));
  }

  accountLockedAlert(
    to: Person,
    locked: { email: string; lockedUntil: Date; ipAddress: string | null },
  ): Promise<EmailMessage> {
    return renderEmail(to.email, accountLockedAlertEmail(this.brand, to, locked));
  }

  accessRequestAlert(
    to: Person,
    requester: { email: string; firstName: string; lastName: string },
    reviewUrl: string,
  ): Promise<EmailMessage> {
    return renderEmail(to.email, accessRequestAlertEmail(this.brand, to, requester, reviewUrl));
  }

  signInReportedAlert(
    to: Person,
    reporter: { email: string; firstName: string; lastName: string },
    attempt: { at: Date; ipAddress: string | null; location: string | null },
  ): Promise<EmailMessage> {
    return renderEmail(to.email, signInReportedAlertEmail(this.brand, to, reporter, attempt));
  }
}
