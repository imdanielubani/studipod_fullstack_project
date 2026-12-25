import type { CatalogueEntry } from './notification-catalogue';

// Plan and payments: a failed payment, a receipt and a paid plan that ended. Sent when
// Stripe tells us (BillingNotices). Part of NOTIFICATION_CATALOGUE; kept here so the main
// catalogue stays readable. Type-only imports: no import cycle at runtime.

export const BILLING_NOTIFICATIONS: readonly CatalogueEntry[] = [
  {
    key: 'billing.payment-failed',
    group: 'billing',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Payment failed',
    sentWhen:
      'A renewal payment for a paid plan didn’t go through. Stripe tries again; the plan stays until the grace period ends.',
    emailTemplate: 'candidate.payment-failed',
    defaults: {
      inApp: {
        title: 'Your payment for {{planName}} didn’t go through',
        body: 'Update your card to keep {{planName}}.',
      },
      push: {
        title: 'Payment didn’t go through',
        body: 'Update your card to keep {{planName}}.',
      },
    },
    fallbackBody: 'Open Plan & billing to update your card.',
  },
  {
    key: 'billing.receipt',
    group: 'billing',
    channels: ['inApp', 'email'],
    isAlwaysOn: false,
    name: 'Payment receipt',
    sentWhen: 'A payment for a paid plan went through (the first one and every renewal).',
    emailTemplate: 'candidate.payment-receipt',
    defaults: {
      inApp: {
        title: 'Payment received: {{amount}}',
        body: 'Thank you. Your {{planName}} plan is paid for.',
      },
    },
    fallbackBody: 'Open Plan & billing to see your invoice.',
  },
  {
    key: 'billing.subscription-ended',
    group: 'billing',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Paid plan ended',
    sentWhen: 'A paid plan ended (cancelled, or payment not made in time). They are on Free now.',
    emailTemplate: 'candidate.subscription-ended',
    defaults: {
      inApp: {
        title: 'Your {{planName}} plan has ended',
        body: 'You are on Free now. You can upgrade again at any time.',
      },
      push: {
        title: 'Your {{planName}} plan has ended',
        body: 'You are on Free now.',
      },
    },
    fallbackBody: 'Open Plan & billing to see your plan.',
  },
];

/** A receipt opens its invoice; the others open Plan & billing. */
export function billingHrefFor(
  key: string,
  data: Readonly<Record<string, unknown>>,
): string | null {
  if (!key.startsWith('billing.')) return null;
  if (key === 'billing.receipt' && typeof data.invoiceId === 'string') {
    return `/settings/plan-and-billing/invoices/${data.invoiceId}`;
  }
  return '/settings/plan-and-billing';
}

/** The words of billing notices, saved with the notice when it was sent. */
export function billingFields(
  key: string,
  data: Readonly<Record<string, unknown>>,
): Record<string, string> {
  if (!key.startsWith('billing.')) return {};
  const fields: Record<string, string> = {};
  for (const name of ['planName', 'amount', 'billingDate'] as const) {
    const value = data[name];
    if (typeof value === 'string' && value) fields[name] = value;
  }
  return fields;
}
