import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { NotificationApi } from './contract';
import { createHttpNotificationApi } from './http-notification-api';

export * from './contract';

let apiPromise: Promise<NotificationApi> | null = null;

async function createNotificationApi(): Promise<NotificationApi> {
  // NODE_ENV is inlined at build time, so production bundles drop this branch
  // and never include the mock module.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockNotificationApi } = await import('./mock-notification-api');
    // NEXT_PUBLIC_MOCK_PUSH=off shows the console as if push isn't set up on the API.
    return createMockNotificationApi({
      pushAvailable: process.env.NEXT_PUBLIC_MOCK_PUSH !== 'off',
    });
  }
  return createHttpNotificationApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The notifications API for this environment (created once per page load). */
export function loadNotificationApi(): Promise<NotificationApi> {
  apiPromise ??= createNotificationApi().catch((error: unknown) => {
    apiPromise = null;
    throw error;
  });
  return apiPromise;
}
