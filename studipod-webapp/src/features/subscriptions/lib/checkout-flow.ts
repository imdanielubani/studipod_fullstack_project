import { isApiError } from '@/lib/api/api-error';

import { BILLING_ERROR_CODES, type BillingApi, type CheckoutInput } from '../api/contract';

/** What starting a checkout led to: the page acts on it (redirect, a message, a toast). */
export type CheckoutOutcome =
  /** Stripe Checkout is ready: send the browser there. */
  | { kind: 'redirect'; url: string }
  /** Already paying: changes happen in Stripe's Customer Portal instead. */
  | { kind: 'portal'; url: string }
  /** Payments aren't set up yet: nothing to pay with. */
  | { kind: 'notConfigured' }
  /** The plan can't be bought (coming soon, hidden or gone). */
  | { kind: 'notForSale' }
  | { kind: 'failed'; error: unknown };

const codeOf = (error: unknown) => (isApiError(error) ? error.code : null);

/**
 * Starts Stripe Checkout for a plan. Nothing is asked of the server when the public
 * settings already say payments are off. Someone already subscribed is sent to the portal.
 */
export async function beginCheckout(
  api: Pick<BillingApi, 'startCheckout' | 'openPortal'>,
  input: CheckoutInput,
  paymentsEnabled: boolean | undefined,
): Promise<CheckoutOutcome> {
  if (paymentsEnabled === false) return { kind: 'notConfigured' };
  try {
    const { url } = await api.startCheckout(input);
    return { kind: 'redirect', url };
  } catch (error: unknown) {
    switch (codeOf(error)) {
      case BILLING_ERROR_CODES.notConfigured:
        return { kind: 'notConfigured' };
      case BILLING_ERROR_CODES.alreadySubscribed: {
        const portal = await openPortalOutcome(api);
        return portal.kind === 'noCustomer' ? { kind: 'failed', error } : portal;
      }
      case BILLING_ERROR_CODES.planNotForSale:
      case BILLING_ERROR_CODES.planNotFound:
        return { kind: 'notForSale' };
      default:
        return { kind: 'failed', error };
    }
  }
}

export type PortalOutcome =
  | { kind: 'portal'; url: string }
  | { kind: 'notConfigured' }
  /** No Stripe customer yet: nothing to manage. */
  | { kind: 'noCustomer' }
  | { kind: 'failed'; error: unknown };

export async function openPortalOutcome(
  api: Pick<BillingApi, 'openPortal'>,
): Promise<PortalOutcome> {
  try {
    const { url } = await api.openPortal();
    return { kind: 'portal', url };
  } catch (error: unknown) {
    const code = codeOf(error);
    if (code === BILLING_ERROR_CODES.notConfigured) return { kind: 'notConfigured' };
    if (code === BILLING_ERROR_CODES.noCustomer) return { kind: 'noCustomer' };
    return { kind: 'failed', error };
  }
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

/**
 * Only real web pages are followed: https anywhere (Stripe), plain http on this computer
 * only. Anything else (`javascript:`, a typo) is refused.
 */
export function isSafeRedirect(url: string): boolean {
  if (!URL.canParse(url)) return false;
  const parsed = new URL(url);
  return (
    parsed.protocol === 'https:' ||
    (parsed.protocol === 'http:' && LOCAL_HOSTS.has(parsed.hostname))
  );
}

/** Leaves for a Stripe page (Checkout, the Customer Portal). False when the URL is refused. */
export function goToStripe(url: string): boolean {
  if (!isSafeRedirect(url)) return false;
  window.location.assign(url);
  return true;
}
