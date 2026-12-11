import { Injectable } from '@nestjs/common';
import { EmailContentService } from '../../email/email-content.service';
import type { EmailMessage } from '../../email/email.service';
import { formatUtc } from '../../email/content/format';

interface Person {
  readonly email: string;
  readonly firstName: string;
}

/** Renders the StudiPod Admin emails with the staff branding and saved wording. */
@Injectable()
export class AdminAuthEmails {
  constructor(private readonly content: EmailContentService) {}

  signInCode(to: Person, code: string, validMinutes: number): Promise<EmailMessage> {
    return this.content.compose('staff.sign-in-code', to.email, {
      firstName: to.firstName,
      code,
      minutes: String(validMinutes),
    });
  }

  passwordLink(
    to: Person,
    url: string,
    kind: 'reset' | 'setup',
    validFor: string,
  ): Promise<EmailMessage> {
    return this.content.compose(
      kind === 'reset' ? 'staff.password-reset' : 'staff.account-setup',
      to.email,
      { firstName: to.firstName, validFor, link: url },
    );
  }

  /**
   * `everywhere`: after a reset link, every session ended. `other-devices`: changed
   * while signed in, so the session used for the change stays signed in.
   */
  passwordChanged(
    to: Person,
    at: Date,
    signedOut: 'everywhere' | 'other-devices' = 'everywhere',
  ): Promise<EmailMessage> {
    return this.content.compose('staff.password-changed', to.email, {
      firstName: to.firstName,
      when: formatUtc(at),
      scope: signedOut,
    });
  }

  accountLockedAlert(
    to: Person,
    locked: { email: string; lockedUntil: Date; ipAddress: string | null },
  ): Promise<EmailMessage> {
    return this.content.compose('staff.account-locked', to.email, {
      firstName: to.firstName,
      lockedEmail: locked.email,
      unlocksAt: formatUtc(locked.lockedUntil),
      ipAddress: locked.ipAddress ?? 'Unknown IP address',
    });
  }

  accessRequestAlert(
    to: Person,
    requester: { email: string; firstName: string; lastName: string },
    reviewUrl: string,
  ): Promise<EmailMessage> {
    return this.content.compose('staff.access-request', to.email, {
      firstName: to.firstName,
      requesterName: `${requester.firstName} ${requester.lastName}`,
      requesterEmail: requester.email,
      link: reviewUrl,
    });
  }

  signInReportedAlert(
    to: Person,
    reporter: { email: string; firstName: string; lastName: string },
    attempt: { at: Date; ipAddress: string | null; location: string | null },
  ): Promise<EmailMessage> {
    return this.content.compose('staff.sign-in-reported', to.email, {
      firstName: to.firstName,
      reporterName: `${reporter.firstName} ${reporter.lastName}`,
      reporterEmail: reporter.email,
      attemptAt: formatUtc(attempt.at),
      from: [attempt.location, attempt.ipAddress].filter(Boolean).join(' · ') || 'Unknown',
    });
  }
}
