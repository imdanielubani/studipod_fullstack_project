import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { UsersApi } from './contract';
import { createHttpUsersApi } from './http-users-api';

export * from './contract';

let usersApiPromise: Promise<UsersApi> | null = null;

async function createUsersApi(): Promise<UsersApi> {
  // NODE_ENV is inlined at build time, so production bundles drop this branch
  // and never include the mock module.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockUsersApi } = await import('./mock-users-api');
    return createMockUsersApi();
  }
  return createHttpUsersApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The users API for this environment (created once per page load). */
export function loadUsersApi(): Promise<UsersApi> {
  usersApiPromise ??= createUsersApi().catch((error: unknown) => {
    usersApiPromise = null;
    throw error;
  });
  return usersApiPromise;
}
