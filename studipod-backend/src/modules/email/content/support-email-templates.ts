import { accountEmail } from './candidate-templates';
import { variable, type TemplateDefinition } from './template-definition';

// Help › Contact support: the email a candidate gets when someone on the support team
// answers their ticket. The reply itself is quoted from the data, never from editable words.

const supportReply = accountEmail({
  key: 'candidate.support-reply',
  name: 'Support replied',
  description:
    'Sent when someone on the support team replies to a ticket the candidate sent from Help › Contact support. The reply is quoted in the email.',
  eyebrow: 'Support',
  variables: [
    variable('ticketNumber', 'Ticket number', '1042'),
    variable('ticketSubject', 'Ticket subject', 'Can’t join group call'),
  ],
  subject: 'We replied to your ticket #{{ticketNumber}}',
  heading: 'We replied to your ticket',
  body: 'Our support team replied to your ticket #{{ticketNumber}}, “{{ticketSubject}}”.\n\nTo answer, open the ticket on StudiPod so the whole conversation stays together.',
  buttonLabel: 'View your ticket',
  quote: true,
  sample: {
    ticketNumber: '1042',
    ticketSubject: 'Can’t join group call',
    message:
      'Thanks for the details. Please refresh the page and allow camera access when your browser asks, then join again.',
    link: 'https://app.studipod.com/help/contact/tickets/ticket-id',
  },
  reason: 'You are receiving this email because you contacted StudiPod support.',
});

export const SUPPORT_EMAIL_TEMPLATES: readonly TemplateDefinition[] = [supportReply];
