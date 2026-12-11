import type { BuiltEmail } from '../../../email/render-email';
import type { EmailBrand } from '../../../email/templates/brand';
import {
  CodeBox,
  DetailList,
  Divider,
  EmailLayout,
  Paragraph,
  PrimaryButton,
  SecurityNotice,
} from '../../../email/templates/email-layout';

// StudiPod Admin emails. Each builder returns the subject, the designed HTML
// (React Email) and a hand-written plain-text version for text-only clients.

const ADMIN_REASON = 'You are receiving this email because you have a StudiPod Admin account.';
const SUPER_ADMIN_REASON =
  'You are receiving this security notice because you are a StudiPod Super Admin.';

interface Person {
  readonly email: string;
  readonly firstName: string;
}

function formatUtc(date: Date): string {
  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function signInCodeEmail(
  brand: EmailBrand,
  to: Person,
  code: string,
  validMinutes: number,
): BuiltEmail {
  return {
    subject: `${code} is your StudiPod Admin sign-in code`,
    element: (
      <EmailLayout
        brand={brand}
        preview={`Your StudiPod Admin sign-in code is ${code}`}
        heading="Your sign-in code"
        reason={ADMIN_REASON}
      >
        <Paragraph>Hi {to.firstName},</Paragraph>
        <Paragraph>Enter this code to finish signing in to StudiPod Admin.</Paragraph>
        <CodeBox code={code} />
        <Paragraph muted>
          The code expires in {validMinutes} minutes and works once. StudiPod will never ask you for
          it by phone or chat.
        </Paragraph>
        <SecurityNotice>
          <strong>Didn&apos;t try to sign in?</strong> Someone may know your password. Change it now
          and tell a Super Admin.
        </SecurityNotice>
      </EmailLayout>
    ),
    text: [
      `Hi ${to.firstName},`,
      `Your StudiPod Admin sign-in code is ${code}.`,
      `It expires in ${validMinutes} minutes and works once. StudiPod will never ask you for it by phone or chat.`,
      "Didn't try to sign in? Someone may know your password. Change it now and tell a Super Admin.",
    ].join('\n\n'),
  };
}

export function passwordLinkEmail(
  brand: EmailBrand,
  to: Person,
  url: string,
  kind: 'reset' | 'setup',
  validFor: string,
): BuiltEmail {
  const isReset = kind === 'reset';
  const heading = isReset ? 'Reset your password' : 'Welcome to StudiPod Admin';
  const intro = isReset
    ? 'We received a request to reset your StudiPod Admin password.'
    : 'An administrator account has been created for you. Set your password to get started.';
  const action = isReset ? 'Reset password' : 'Set your password';
  const expiry = `This link works once and expires in ${validFor}.`;
  const ignore = isReset
    ? "If you didn't ask for this, you can ignore this email: your password won't change."
    : 'If you were not expecting this, you can ignore this email.';
  return {
    subject: isReset ? 'Reset your StudiPod Admin password' : 'Set up your StudiPod Admin account',
    element: (
      <EmailLayout brand={brand} preview={intro} heading={heading} reason={ADMIN_REASON}>
        <Paragraph>Hi {to.firstName},</Paragraph>
        <Paragraph>{intro}</Paragraph>
        <PrimaryButton href={url} label={action} />
        <Paragraph muted>{expiry}</Paragraph>
        <Paragraph muted>{ignore}</Paragraph>
      </EmailLayout>
    ),
    text: [`Hi ${to.firstName},`, intro, `${action}: ${url}`, expiry, ignore].join('\n\n'),
  };
}

/**
 * `everywhere`: after a reset link, every session ended. `other-devices`: changed
 * while signed in, so the session used for the change stays signed in.
 */
export function passwordChangedEmail(
  brand: EmailBrand,
  to: Person,
  at: Date,
  signedOut: 'everywhere' | 'other-devices' = 'everywhere',
): BuiltEmail {
  const when = formatUtc(at);
  const scope =
    signedOut === 'everywhere'
      ? 'you have been signed out on every device'
      : 'you have been signed out on your other devices';
  return {
    subject: 'Your StudiPod Admin password was changed',
    element: (
      <EmailLayout
        brand={brand}
        preview={`Your password was changed and ${scope.replace('you have been ', 'you were ')}.`}
        heading="Your password was changed"
        reason={ADMIN_REASON}
      >
        <Paragraph>Hi {to.firstName},</Paragraph>
        <Paragraph>
          Your StudiPod Admin password was changed on {when}. For your security, {scope}.
        </Paragraph>
        <SecurityNotice>
          <strong>Wasn&apos;t you?</strong> Contact a Super Admin immediately so they can lock the
          account.
        </SecurityNotice>
      </EmailLayout>
    ),
    text: [
      `Hi ${to.firstName},`,
      `Your StudiPod Admin password was changed on ${when}. For your security, ${scope}.`,
      "Wasn't you? Contact a Super Admin immediately so they can lock the account.",
    ].join('\n\n'),
  };
}

export function accountLockedAlertEmail(
  brand: EmailBrand,
  to: Person,
  locked: { email: string; lockedUntil: Date; ipAddress: string | null },
): BuiltEmail {
  const rows: (readonly [string, string])[] = [
    ['Account', locked.email],
    ['Unlocks at', formatUtc(locked.lockedUntil)],
    ['Last attempt from', locked.ipAddress ?? 'Unknown IP address'],
  ];
  return {
    subject: `Admin account locked: ${locked.email}`,
    element: (
      <EmailLayout
        brand={brand}
        preview={`${locked.email} was locked after repeated failed sign-ins.`}
        heading="An admin account was locked"
        reason={SUPER_ADMIN_REASON}
      >
        <Paragraph>Hi {to.firstName},</Paragraph>
        <Paragraph>
          This administrator account was locked after 5 failed sign-in attempts. It unlocks
          automatically.
        </Paragraph>
        <DetailList rows={rows} />
        <Paragraph muted>
          If this looks unexpected, review the audit log and contact the account owner.
        </Paragraph>
      </EmailLayout>
    ),
    text: [
      `Hi ${to.firstName},`,
      'This administrator account was locked after 5 failed sign-in attempts. It unlocks automatically.',
      rows.map(([label, value]) => `${label}: ${value}`).join('\n'),
      'If this looks unexpected, review the audit log and contact the account owner.',
    ].join('\n\n'),
  };
}

export function accessRequestAlertEmail(
  brand: EmailBrand,
  to: Person,
  requester: { email: string; firstName: string; lastName: string },
  reviewUrl: string,
): BuiltEmail {
  const name = `${requester.firstName} ${requester.lastName}`;
  return {
    subject: `Admin access request from ${requester.email}`,
    element: (
      <EmailLayout
        brand={brand}
        preview={`${name} asked for access to StudiPod Admin.`}
        heading="New access request"
        reason={SUPER_ADMIN_REASON}
      >
        <Paragraph>Hi {to.firstName},</Paragraph>
        <Paragraph>A StudiPod staff member has asked for access to the admin console.</Paragraph>
        <DetailList
          rows={[
            ['Name', name],
            ['Email', requester.email],
          ]}
        />
        <Divider />
        <PrimaryButton href={reviewUrl} label="Open StudiPod Admin" />
        <Paragraph muted>Assign a role only if they need it for their work.</Paragraph>
      </EmailLayout>
    ),
    text: [
      `Hi ${to.firstName},`,
      'A StudiPod staff member has asked for access to the admin console.',
      `Name: ${name}\nEmail: ${requester.email}`,
      `Open StudiPod Admin: ${reviewUrl}`,
      'Assign a role only if they need it for their work.',
    ].join('\n\n'),
  };
}

export function signInReportedAlertEmail(
  brand: EmailBrand,
  to: Person,
  reporter: { email: string; firstName: string; lastName: string },
  attempt: { at: Date; ipAddress: string | null; location: string | null },
): BuiltEmail {
  const name = `${reporter.firstName} ${reporter.lastName}`;
  const rows: (readonly [string, string])[] = [
    ['Account', reporter.email],
    ['Attempt at', formatUtc(attempt.at)],
    ['From', [attempt.location, attempt.ipAddress].filter(Boolean).join(' · ') || 'Unknown'],
  ];
  const advice =
    'Someone may be trying to get into this account. Review the audit log, and lock the account if the attempts continue.';
  return {
    subject: `Suspicious sign-in reported by ${reporter.email}`,
    element: (
      <EmailLayout
        brand={brand}
        preview={`${name} reported a failed sign-in that wasn't them.`}
        heading="A failed sign-in was reported"
        reason={SUPER_ADMIN_REASON}
      >
        <Paragraph>Hi {to.firstName},</Paragraph>
        <Paragraph>
          {name} says this failed sign-in attempt on their account was not them.
        </Paragraph>
        <DetailList rows={rows} />
        <SecurityNotice>{advice}</SecurityNotice>
      </EmailLayout>
    ),
    text: [
      `Hi ${to.firstName},`,
      `${name} says this failed sign-in attempt on their account was not them.`,
      rows.map(([label, value]) => `${label}: ${value}`).join('\n'),
      advice,
    ].join('\n\n'),
  };
}
