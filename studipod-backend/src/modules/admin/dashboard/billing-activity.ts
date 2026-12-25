import { formatUsd } from '../../subscriptions/billing-money';
import { BILLING_AUDIT } from '../../subscriptions/billing.constants';
import { userReference } from '../users/admin-users-present';

// Activity log lines for Billing: plans, prices, subscriptions, refunds, complimentary plans
// and settings. Candidates are named by reference, never by contact details.

type Metadata = Record<string, unknown> | null;

const text = (metadata: Metadata, key: string): string | null => {
  const value = metadata?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
};

const who = (metadata: Metadata): string => {
  const userId = text(metadata, 'userId');
  return userId ? userReference(userId) : 'a candidate';
};

const INTERVAL_WORDS: Record<string, string> = { month: 'monthly', year: 'yearly' };

function priceLine(metadata: Metadata): string {
  const plan = text(metadata, 'name') ?? 'a plan';
  const interval = INTERVAL_WORDS[text(metadata, 'interval') ?? ''] ?? '';
  const to = metadata?.to;
  const label = interval ? `the ${interval} price of ${plan}` : `a price of ${plan}`;
  return typeof to === 'number' ? `Changed ${label} to ${formatUsd(to)}` : `Removed ${label}`;
}

export function billingLine(action: string, metadata: Metadata): string | null {
  const plan = text(metadata, 'name') ?? text(metadata, 'plan') ?? 'a plan';
  switch (action) {
    case BILLING_AUDIT.planCreated:
      return `Added the ${plan} plan`;
    case BILLING_AUDIT.planUpdated:
      return `Edited the ${plan} plan`;
    case BILLING_AUDIT.priceChanged:
      return priceLine(metadata);
    case BILLING_AUDIT.plansReordered:
      return 'Reordered the plans';
    case BILLING_AUDIT.subscriptionCancelled:
      return `Cancelled the subscription of ${who(metadata)} at period end`;
    case BILLING_AUDIT.subscriptionResumed:
      return `Resumed the subscription of ${who(metadata)}`;
    case BILLING_AUDIT.refunded: {
      const amount = text(metadata, 'amount');
      return amount ? `Refunded ${amount} to ${who(metadata)}` : `Refunded ${who(metadata)}`;
    }
    case BILLING_AUDIT.overrideGranted:
      return `Gave ${who(metadata)} a complimentary ${plan} plan`;
    case BILLING_AUDIT.overrideEnded:
      return `Ended the complimentary ${plan} plan of ${who(metadata)}`;
    case BILLING_AUDIT.settingsUpdated:
      return 'Changed the billing settings';
    default:
      return null;
  }
}

export const BILLING_ACTIVITY_ACTIONS = [
  BILLING_AUDIT.planCreated,
  BILLING_AUDIT.planUpdated,
  BILLING_AUDIT.priceChanged,
  BILLING_AUDIT.plansReordered,
  BILLING_AUDIT.subscriptionCancelled,
  BILLING_AUDIT.subscriptionResumed,
  BILLING_AUDIT.refunded,
  BILLING_AUDIT.overrideGranted,
  BILLING_AUDIT.overrideEnded,
  BILLING_AUDIT.settingsUpdated,
] as const;
