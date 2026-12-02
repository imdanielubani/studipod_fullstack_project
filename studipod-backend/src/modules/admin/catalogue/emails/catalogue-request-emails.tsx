import type { BuiltEmail } from '../../../email/render-email';
import type { EmailBrand } from '../../../email/templates/brand';
import { EmailLayout, Paragraph, PrimaryButton } from '../../../email/templates/email-layout';

// Emails to candidates who used "Request it" in onboarding.

const REASON =
  'You are receiving this email because you asked StudiPod to add something to its lists.';

interface Person {
  readonly email: string;
  readonly firstName: string;
}

export function requestAddedEmail(
  brand: EmailBrand,
  to: Person,
  kind: 'exam' | 'profession',
  asked: string,
  added: string,
  url: string,
  matched: boolean,
  /** Whether it was put on their profile (it isn't when it doesn't fit their answers). */
  given: boolean,
): BuiltEmail {
  const where = kind === 'exam' ? 'your exams' : 'your profile';
  const found = matched
    ? `You asked us to add “${asked}”. It’s already in StudiPod as ${added}`
    : `You asked us to add “${asked}”. ${added} is now in StudiPod`;
  const intro = given
    ? `${found}, and we’ve added it to ${where}.`
    : `${found}. You can choose it in Settings.`;
  const subject = given ? `${added} is on your StudiPod profile` : `${added} is now on StudiPod`;
  const footer = given
    ? 'You can change it at any time in Settings.'
    : 'Thanks for helping us improve StudiPod.';
  return {
    subject,
    element: (
      <EmailLayout
        brand={brand}
        preview={intro}
        heading={matched ? 'We found it for you' : 'Your request was added'}
        reason={REASON}
      >
        <Paragraph>Hi {to.firstName},</Paragraph>
        <Paragraph>{intro}</Paragraph>
        <PrimaryButton href={url} label="Open StudiPod" />
        <Paragraph muted>{footer}</Paragraph>
      </EmailLayout>
    ),
    text: [`Hi ${to.firstName},`, intro, `Open StudiPod: ${url}`, footer].join('\n\n'),
  };
}

export function requestDeclinedEmail(
  brand: EmailBrand,
  to: Person,
  asked: string,
  reason: string,
  message: string | null,
): BuiltEmail {
  const intro = `Thanks for asking us to add “${asked}”. We’re not adding it for now. ${reason}`;
  return {
    subject: `About your request: ${asked}`,
    element: (
      <EmailLayout brand={brand} preview={intro} heading="About your request" reason={REASON}>
        <Paragraph>Hi {to.firstName},</Paragraph>
        <Paragraph>{intro}</Paragraph>
        {message ? <Paragraph>{message}</Paragraph> : null}
        <Paragraph muted>You can keep using StudiPod with the options that are listed.</Paragraph>
      </EmailLayout>
    ),
    text: [
      `Hi ${to.firstName},`,
      intro,
      ...(message ? [message] : []),
      'You can keep using StudiPod with the options that are listed.',
    ].join('\n\n'),
  };
}
