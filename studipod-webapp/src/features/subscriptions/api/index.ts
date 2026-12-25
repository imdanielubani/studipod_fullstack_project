import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import { BILLING_ERROR_CODES, type BillingApi } from './contract';
import { createHttpBillingApi } from './http-billing-api';

export * from './contract';

let apiPromise: Promise<BillingApi> | null = null;

/**
 * The real billing API. There is no sample: without an API URL (or with the sign-in mock,
 * which has no backend) every call answers "payments aren't set up", so no made-up plan,
 * price or invoice is ever shown.
 */
async function createBillingApi(): Promise<BillingApi> {
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    return createUnavailableBillingApi();
  }
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it).
    baseUrl = null;
  }
  return baseUrl ? createHttpBillingApi(baseUrl) : createUnavailableBillingApi();
}

function createUnavailableBillingApi(): BillingApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: BILLING_ERROR_CODES.notConfigured,
        message: 'Payments are not set up.',
      }),
    );
  return {
    plans: unavailable,
    me: unavailable,
    startCheckout: unavailable,
    syncCheckout: unavailable,
    openPortal: unavailable,
    invoices: unavailable,
    invoice: unavailable,
    joinWaitlist: unavailable,
  };
}

/** The billing API for this environment (created once per page load). */
export function loadBillingApi(): Promise<BillingApi> {
  apiPromise ??= createBillingApi().catch((error: unknown) => {
    apiPromise = null;
    throw error;
  });
  return apiPromise;
}
