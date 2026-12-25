import { isApiError } from '@/services/http/api-error';

import { BILLING_ERROR_CODES as CODES } from '../api/contract';

/**
 * What to tell the administrator when a billing change is refused for a reason they can act
 * on. Null for anything else (the caller shows the generic "Something went wrong" toast).
 */
export function billingProblem(error: unknown): string | null {
  if (!isApiError(error)) return null;
  switch (error.code) {
    case CODES.notConfigured:
      return 'Payments aren’t set up yet. Add the Stripe keys on the server, then try again.';
    case CODES.stripeFailed:
      return 'Stripe didn’t accept the change. Nothing was changed here. Try again in a moment.';
    case CODES.invalidState:
      return 'This can’t be done in its current state. Close this to see the latest.';
    case CODES.keyTaken:
      return 'Another plan already uses this key. Choose a different one.';
    case CODES.defaultPlan:
      return 'The Free plan can’t have prices or a coming soon label, and can’t be hidden.';
    case CODES.invalidOrder:
      return 'The plans changed while you were ordering them. Reload and try again.';
    case CODES.planNotFound:
      return 'This plan no longer exists.';
    case CODES.subscriptionNotFound:
      return 'This subscription no longer exists.';
    case CODES.paymentNotFound:
      return 'This payment no longer exists.';
    case CODES.validation:
      return 'Some details aren’t valid. Check the highlighted fields and try again.';
    default:
      return error.status === 404 ? 'This no longer exists.' : null;
  }
}

export const isNotFound = (error: unknown) => isApiError(error) && error.status === 404;
