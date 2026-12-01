import { render } from '@react-email/components';
import type { ReactElement } from 'react';
import type { EmailMessage } from './email.service';

/** A template's output before rendering. */
export interface BuiltEmail {
  readonly subject: string;
  readonly element: ReactElement;
  /** Hand-written plain-text version, sent alongside the HTML. */
  readonly text: string;
}

/**
 * Renders a template to the HTML sent by EmailService. React escapes every
 * interpolated value, so names and addresses cannot inject markup.
 */
export async function renderEmail(to: string, email: BuiltEmail): Promise<EmailMessage> {
  return {
    to,
    subject: email.subject,
    html: await render(email.element),
    text: email.text,
  };
}
