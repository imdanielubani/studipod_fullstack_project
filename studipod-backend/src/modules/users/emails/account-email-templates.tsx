import type { BuiltEmail } from '../../email/render-email';
import type { EmailBrand } from '../../email/templates/brand';
import {
  EmailLayout,
  Paragraph,
  PrimaryButton,
  SecurityNotice,
} from '../../email/templates/email-layout';

// Candidate emails about the account itself: deactivation requests and changes an
// administrator made. Each builder returns the subject, the HTML and a plain-text version.

const REASON = 'You are receiving this email because you have a StudiPod account.';
const SUPPORT = 'If you have questions, reply to this email or contact StudiPod support.';

export interface AccountEmailPerson {
  readonly email: string;
  readonly firstName: string;
}

/** "22 December 2026" in UTC. */
export function formatEmailDate(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function simpleEmail(
  brand: EmailBrand,
  to: AccountEmailPerson,
  content: {
    subject: string;
    heading: string;
    lines: readonly string[];
    quote?: string;
    button?: { href: string; label: string };
  },
): BuiltEmail {
  const { subject, heading, lines, quote, button } = content;
  return {
    subject,
    element: (
      <EmailLayout brand={brand} preview={lines[0] ?? heading} heading={heading} reason={REASON}>
        <Paragraph>Hi {to.firstName},</Paragraph>
        {lines.map((line) => (
          <Paragraph key={line}>{line}</Paragraph>
        ))}
        {quote ? <SecurityNotice>{quote}</SecurityNotice> : null}
        {button ? <PrimaryButton href={button.href} label={button.label} /> : null}
        <Paragraph>{SUPPORT}</Paragraph>
      </EmailLayout>
    ),
    text: [
      `Hi ${to.firstName},`,
      ...lines,
      ...(quote ? [`“${quote}”`] : []),
      ...(button ? [`${button.label}: ${button.href}`] : []),
      SUPPORT,
    ].join('\n\n'),
  };
}

export const deactivationRequestedEmail = (
  brand: EmailBrand,
  to: AccountEmailPerson,
  answerBy: Date,
): BuiltEmail =>
  simpleEmail(brand, to, {
    subject: 'We got your request to delete your StudiPod account',
    heading: 'We got your request',
    lines: [
      `We’ll answer by ${formatEmailDate(answerBy)}. Until then your account works as usual.`,
      'Changed your mind? Cancel the request in Settings › Delete account.',
    ],
  });

export const deactivationDeclinedEmail = (
  brand: EmailBrand,
  to: AccountEmailPerson,
  message: string,
): BuiltEmail =>
  simpleEmail(brand, to, {
    subject: 'About your request to delete your StudiPod account',
    heading: 'Your account stays open',
    lines: ['We looked at your request to delete your account and can’t do it yet. Here’s why:'],
    quote: message,
  });

export const accountClosedEmail = (
  brand: EmailBrand,
  to: AccountEmailPerson,
  eraseOn: Date,
  logInUrl: string,
): BuiltEmail =>
  simpleEmail(brand, to, {
    subject: 'Your StudiPod account is closed',
    heading: 'Your account is closed',
    lines: [
      'As you asked, we closed your StudiPod account and signed you out everywhere.',
      `Your profile, messages and activity are erased on ${formatEmailDate(eraseOn)}. To keep your account, log in before then.`,
    ],
    button: { href: logInUrl, label: 'Keep my account' },
  });

export const accountReopenedEmail = (brand: EmailBrand, to: AccountEmailPerson): BuiltEmail =>
  simpleEmail(brand, to, {
    subject: 'Your StudiPod account is open again',
    heading: 'Welcome back',
    lines: ['You logged in, so your account is open again and won’t be erased.'],
  });

export const accountReactivatedEmail = (
  brand: EmailBrand,
  to: AccountEmailPerson,
  logInUrl: string,
): BuiltEmail =>
  simpleEmail(brand, to, {
    subject: 'Your StudiPod account is active again',
    heading: 'Your account is active again',
    lines: ['Our team reviewed your account and lifted the suspension. You can log in again.'],
    button: { href: logInUrl, label: 'Log in' },
  });

export const accountBlockedEmail = (brand: EmailBrand, to: AccountEmailPerson): BuiltEmail =>
  simpleEmail(brand, to, {
    subject: 'Your StudiPod account is blocked',
    heading: 'Your account is blocked',
    lines: [
      'Our team blocked your StudiPod account because it broke our community rules. You’ve been signed out and can’t log in.',
    ],
  });

export const accountUnblockedEmail = (
  brand: EmailBrand,
  to: AccountEmailPerson,
  logInUrl: string,
): BuiltEmail =>
  simpleEmail(brand, to, {
    subject: 'Your StudiPod account is unblocked',
    heading: 'Your account is unblocked',
    lines: ['Our team reviewed your account and lifted the block. You can log in again.'],
    button: { href: logInUrl, label: 'Log in' },
  });
