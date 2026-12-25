import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { BillingApi } from './contract';
import { createHttpBillingApi } from './http-billing-api';

export * from './contract';

let billingApi: BillingApi | null = null;

/**
 * The Billing API (created once per page load). It always talks to studipod-backend:
 * billing has no sample data, so screens show real figures or an empty state.
 */
export function loadBillingApi(): Promise<BillingApi> {
  billingApi ??= createHttpBillingApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
  return Promise.resolve(billingApi);
}
