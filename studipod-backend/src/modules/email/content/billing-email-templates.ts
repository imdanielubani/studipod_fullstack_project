import { accountEmail } from './candidate-templates';
import { variable, type TemplateDefinition } from './template-definition';

// Plan and payments: what Stripe told us about a candidate's paid plan. Sent by the worker
// to people with email on for "Plan and payments" in Settings › Notifications. Amounts are
// in US dollars for everyone.

const REASON =
  'You are receiving this email because email is on for Plan and payments in your StudiPod settings. You can change it in Settings › Notifications.';

const paymentFailed = accountEmail({
  key: 'candidate.payment-failed',
  name: 'Payment failed',
  description:
    'Sent when a renewal payment for a paid plan didn’t go through. Stripe tries again; the plan stays until the grace period ends.',
  eyebrow: 'Plan & billing',
  variables: [
    variable('planName', 'Plan name', 'Plus'),
    variable('amount', 'Amount', '$9.99'),
    variable('billingDate', 'Date', 'Fri 1 Jan 2027'),
  ],
  subject: 'Your payment for {{planName}} didn’t go through',
  heading: 'We couldn’t take your payment',
  body: 'Your payment of {{amount}} for {{planName}} didn’t go through. We’ll try again over the next few days.\n\nUpdate your card in Plan & billing to keep {{planName}}. If it still can’t be paid by {{billingDate}}, you’ll move to Free.',
  buttonLabel: 'Update your card',
  sample: {
    planName: 'Plus',
    amount: '$9.99',
    billingDate: 'Fri 1 Jan 2027',
    link: 'https://app.studipod.com/settings/plan-and-billing',
  },
  reason: REASON,
});

const receipt = accountEmail({
  key: 'candidate.payment-receipt',
  name: 'Payment receipt',
  description: 'Sent when a payment for a paid plan went through: the first one and every renewal.',
  eyebrow: 'Plan & billing',
  variables: [
    variable('planName', 'Plan name', 'Plus'),
    variable('amount', 'Amount', '$9.99'),
    variable('billingDate', 'Date', 'Fri 1 Jan 2027'),
  ],
  subject: 'Your StudiPod receipt: {{amount}}',
  heading: 'Thank you for your payment',
  body: 'We received {{amount}} for {{planName}} on {{billingDate}}.\n\nYour invoice is in Plan & billing, where you can download it.',
  buttonLabel: 'See your invoice',
  sample: {
    planName: 'Plus',
    amount: '$9.99',
    billingDate: 'Fri 1 Jan 2027',
    link: 'https://app.studipod.com/settings/plan-and-billing',
  },
  reason: REASON,
});

const ended = accountEmail({
  key: 'candidate.subscription-ended',
  name: 'Paid plan ended',
  description:
    'Sent when a paid plan ended, because it was cancelled or the payment wasn’t made in time.',
  eyebrow: 'Plan & billing',
  variables: [
    variable('planName', 'Plan name', 'Plus'),
    variable('billingDate', 'Date', 'Fri 1 Jan 2027'),
  ],
  subject: 'Your {{planName}} plan has ended',
  heading: 'You’re on Free now',
  body: 'Your {{planName}} plan ended on {{billingDate}}, so you’re on the Free plan.\n\nYour partners, messages and sessions are all still here. You can upgrade again at any time.',
  buttonLabel: 'See plans',
  sample: {
    planName: 'Plus',
    billingDate: 'Fri 1 Jan 2027',
    link: 'https://app.studipod.com/settings/plan-and-billing',
  },
  reason: REASON,
});

export const BILLING_EMAIL_TEMPLATES: readonly TemplateDefinition[] = [
  paymentFailed,
  receipt,
  ended,
];
