import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { NotificationApi } from './contract';
import { createHttpNotificationApi } from './http-notification-api';

export * from './contract';

let apiPromise: Promise<NotificationApi> | null = null;

async function createNotificationApi(): Promise<NotificationApi> {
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
