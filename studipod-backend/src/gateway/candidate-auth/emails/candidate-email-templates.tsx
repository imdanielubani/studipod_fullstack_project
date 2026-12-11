import type { BuiltEmail } from '../../../modules/email/render-email';
import type { EmailBrand } from '../../../modules/email/templates/brand';
import {
  CodeBox,
  EmailLayout,
  Paragraph,
  PrimaryButton,
  SecurityNotice,
} from '../../../modules/email/templates/email-layout';

// StudiPod candidate emails. Each builder returns the subject, the designed HTML
// (React Email) and a hand-written plain-text version for text-only clients.

const REASON = 'You are receiving this email because you have a StudiPod account.';

interface Person {
  readonly email: string;
  readonly firstName: string;
}

function formatUtc(date: Date): string {
  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

/** The 6-digit code plus a link back to the Verify email screen. */
export function verificationCodeEmail(
  brand: EmailBrand,
  to: Person,
  code: string,
  verifyUrl: string,
  validHours: number,
): BuiltEmail {
  return {
    subject: `${code} is your StudiPod verification code`,
    element: (
      <EmailLayout
        brand={brand}
        preview={`Your StudiPod verification code is ${code}`}
        heading="Verify your email"
        reason={REASON}
      >
        <Paragraph>Hi {to.firstName},</Paragraph>
        <Paragraph>Enter this code in StudiPod to confirm your email address.</Paragraph>
        <CodeBox code={code} />
        <PrimaryButton href={verifyUrl} label="Open StudiPod" />
        <Paragraph muted>
          The code expires in {validHours} hours. StudiPod will never ask you for it by phone or
          chat.
        </Paragraph>
        <SecurityNotice>
          <strong>Didn&apos;t create an account?</strong> You can ignore this email.
        </SecurityNotice>
      </EmailLayout>
    ),
    text: [
      `Hi ${to.firstName},`,
      `Your StudiPod verification code is ${code}.`,
      `Enter it here: ${verifyUrl}`,
      `It expires in ${validHours} hours. StudiPod will never ask you for it by phone or chat.`,
      "Didn't create an account? You can ignore this email.",
    ].join('\n\n'),
  };
}

export function passwordResetEmail(
  brand: EmailBrand,
  to: Person,
  url: string,
  validFor: string,
): BuiltEmail {
  const intro = 'We received a request to reset your StudiPod password.';
  const expiry = `This link works once and expires in ${validFor}.`;
  const ignore =
    "If you didn't ask for this, you can ignore this email: your password won't change.";
  return {
    subject: 'Reset your StudiPod password',
    element: (
      <EmailLayout brand={brand} preview={intro} heading="Reset your password" reason={REASON}>
        <Paragraph>Hi {to.firstName},</Paragraph>
        <Paragraph>{intro}</Paragraph>
        <PrimaryButton href={url} label="Reset password" />
        <Paragraph muted>{expiry}</Paragraph>
        <Paragraph muted>{ignore}</Paragraph>
      </EmailLayout>
    ),
    text: [`Hi ${to.firstName},`, intro, `Reset password: ${url}`, expiry, ignore].join('\n\n'),
  };
}

export function passwordChangedEmail(
  brand: EmailBrand,
  to: Person,
  at: Date,
  loggedOutEverywhere: boolean,
): BuiltEmail {
  const when = formatUtc(at);
  const scope = loggedOutEverywhere
    ? 'You have been logged out on every device.'
    : 'Devices that were logged in stay logged in.';
  const warning =
    "If you didn't do this, reset your password straight away and contact StudiPod support.";
  return {
    subject: 'Your StudiPod password was changed',
    element: (
      <EmailLayout
        brand={brand}
        preview={`Your StudiPod password was changed on ${when}.`}
        heading="Your password was changed"
        reason={REASON}
      >
        <Paragraph>Hi {to.firstName},</Paragraph>
        <Paragraph>
          Your StudiPod password was changed on {when}. {scope}
        </Paragraph>
        <SecurityNotice>
          <strong>Wasn&apos;t you?</strong> {warning}
        </SecurityNotice>
      </EmailLayout>
    ),
    text: [
      `Hi ${to.firstName},`,
      `Your StudiPod password was changed on ${when}. ${scope}`,
      `Wasn't you? ${warning}`,
    ].join('\n\n'),
  };
}
