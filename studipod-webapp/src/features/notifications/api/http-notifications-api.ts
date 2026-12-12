import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import {
  NOTIFICATIONS_PAGE_SIZE,
  PREFERENCE_GROUPS,
  type NotificationPreferences,
  type NotificationsApi,
  type NotificationsPage,
  type NotificationView,
} from './contract';

/** Notifications routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const NOTIFICATIONS_ENDPOINTS = {
  list: '/notifications',
  unreadCount: '/notifications/unread-count',
  read: '/notifications/read',
  preferences: '/notifications/preferences',
  pushSubscriptions: '/notifications/push-subscriptions',
} as const;

const isoDate = z.iso.datetime({ offset: true });
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const notificationSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  title: z.string(),
  body: z.string(),
  href: z.string(),
  isUnread: z.boolean(),
  createdAt: isoDate,
  actor: z
    .object({
      id: z.string().min(1),
      name: z.string(),
      initials: z.string(),
      avatarUrl: z.string().nullable(),
    })
    .nullable(),
}) satisfies z.ZodType<NotificationView>;

export const notificationsPageSchema = z.object({
  items: z.array(notificationSchema),
  nextCursor: z.string().min(1).nullable(),
  unreadCount: z.number().int().nonnegative(),
}) satisfies z.ZodType<NotificationsPage>;

export const preferencesSchema = z.object({
  groups: z.array(
    z.object({
      group: z.enum(PREFERENCE_GROUPS),
      email: z.boolean(),
      push: z.boolean(),
      canChange: z.boolean(),
    }),
  ),
  quietHours: z.object({ start: clock, end: clock }).nullable(),
  push: z.object({ isAvailable: z.boolean(), publicKey: z.string().min(1).nullable() }),
}) satisfies z.ZodType<NotificationPreferences>;

const countSchema = z.object({ count: z.number().int().nonnegative() });
const idSchema = z.object({ id: z.string().min(1) });

/** `?cursor=…&limit=…` for a page of notifications. */
export function listSearch(options: { cursor?: string | null; limit?: number } = {}): string {
  const params = new URLSearchParams();
  if (options.cursor) params.set('cursor', options.cursor);
  params.set('limit', String(options.limit ?? NOTIFICATIONS_PAGE_SIZE));
  return `?${params.toString()}`;
}

export function createHttpNotificationsApi(baseUrl: string): NotificationsApi {
  const call = <T>(
    path: string,
    schema: z.ZodType<T> | null,
    init: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown } = {},
  ) =>
    withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, path, { ...init, schema, accessToken }),
    );

  return {
    list: (options) =>
      call(`${NOTIFICATIONS_ENDPOINTS.list}${listSearch(options)}`, notificationsPageSchema),
    unreadCount: async () => (await call(NOTIFICATIONS_ENDPOINTS.unreadCount, countSchema)).count,
    markRead: async (ids) => {
      await call(NOTIFICATIONS_ENDPOINTS.read, null, {
        method: 'POST',
        body: ids ? { ids: [...ids] } : {},
      });
    },
    preferences: () => call(NOTIFICATIONS_ENDPOINTS.preferences, preferencesSchema),
    updatePreferences: (change) =>
      call(NOTIFICATIONS_ENDPOINTS.preferences, preferencesSchema, {
        method: 'PATCH',
        body: change,
      }),
    subscribePush: (subscription) =>
      call(NOTIFICATIONS_ENDPOINTS.pushSubscriptions, idSchema, {
        method: 'POST',
        body: subscription,
      }),
    unsubscribePush: async (endpoint) => {
      await call(NOTIFICATIONS_ENDPOINTS.pushSubscriptions, null, {
        method: 'DELETE',
        body: { endpoint },
      });
    },
  };
}
