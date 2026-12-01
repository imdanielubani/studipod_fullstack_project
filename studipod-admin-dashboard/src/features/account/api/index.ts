import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { AccountApi } from './contract';
import { createHttpAccountApi } from './http-account-api';

export * from './contract';

let accountApiPromise: Promise<AccountApi> | null = null;

async function createAccountApi(): Promise<AccountApi> {
  // NODE_ENV is inlined at build time, so production bundles drop this branch
  // and never include the mock module.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockAccountApi } = await import('./mock-account-api');
    return createMockAccountApi();
  }
  return createHttpAccountApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The account API for this environment (created once per page load). */
export function loadAccountApi(): Promise<AccountApi> {
  accountApiPromise ??= createAccountApi().catch((error: unknown) => {
    accountApiPromise = null;
    throw error;
  });
  return accountApiPromise;
}
