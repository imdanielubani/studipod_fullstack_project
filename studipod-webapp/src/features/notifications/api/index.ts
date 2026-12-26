import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import { NOTIFICATIONS_ERROR_CODES, type NotificationsApi } from './contract';
import { createHttpNotificationsApi } from './http-notifications-api';

export * from './contract';

let notificationsApiPromise: Promise<NotificationsApi> | null = null;

/** For builds without an API URL: every call reports Notifications as unavailable. */
export function createUnavailableNotificationsApi(): NotificationsApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: NOTIFICATIONS_ERROR_CODES.unavailable,
        message: 'Notifications are not available yet.',
      }),
    );
  return {
    list: unavailable,
    unreadCount: unavailable,
    markRead: unavailable,
    remove: unavailable,
    clear: unavailable,
    preferences: unavailable,
    updatePreferences: unavailable,
    subscribePush: unavailable,
    unsubscribePush: unavailable,
    sendTestPush: unavailable,
  };
}

async function createNotificationsApi(): Promise<NotificationsApi> {
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  return baseUrl ? createHttpNotificationsApi(baseUrl) : createUnavailableNotificationsApi();
}

/** The Notifications API for this environment (created once per page load). */
export function loadNotificationsApi(): Promise<NotificationsApi> {
  notificationsApiPromise ??= createNotificationsApi().catch((error: unknown) => {
    notificationsApiPromise = null;
    throw error;
  });
  return notificationsApiPromise;
}
