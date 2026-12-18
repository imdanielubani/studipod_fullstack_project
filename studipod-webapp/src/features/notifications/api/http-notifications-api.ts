import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { isApiError } from '@/lib/api/api-error';
import { apiRequest } from '@/lib/api/http-client';

import {
  GROUP_DIGESTS,
  NOTIFICATIONS_ERROR_CODES,
  NOTIFICATIONS_PAGE_SIZE,
  PREFERENCE_GROUPS,
  type ClearResult,
  type NotificationPreferences,
  type NotificationsApi,
  type NotificationsPage,
  type NotificationView,
  type PreferenceGroup,
} from './contract';

/** Notifications routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const NOTIFICATIONS_ENDPOINTS = {
  list: '/notifications',
  unreadCount: '/notifications/unread-count',
  read: '/notifications/read',
  preferences: '/notifications/preferences',
  pushSubscriptions: '/notifications/push-subscriptions',
  testPush: '/notifications/push-subscriptions/test',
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

const isKnownGroup = (group: string): group is PreferenceGroup =>
  (PREFERENCE_GROUPS as readonly string[]).includes(group);

export const preferencesSchema = z
  .object({
    // A group this app doesn't know yet (the API added one) is left out, not an error.
    groups: z
      .array(
        z.object({
          group: z.string(),
          email: z.boolean(),
          push: z.boolean(),
          canChange: z.boolean(),
        }),
      )
      .transform((groups) =>
        groups.flatMap((entry) => {
          const { group } = entry;
          return isKnownGroup(group) ? [{ ...entry, group }] : [];
        }),
      ),
    quietHours: z.object({ start: clock, end: clock }).nullable(),
    push: z.object({ isAvailable: z.boolean(), publicKey: z.string().min(1).nullable() }),
    // An older API without these: no reminder choices to offer, and emails one by one.
    reminderTimes: z.array(z.number()).catch([]).default([]),
    availableReminderTimes: z.array(z.number().int().positive()).catch([]).default([]),
    groupDigest: z.enum(GROUP_DIGESTS).catch('instant').default('instant'),
  })
  .transform((preferences) => {
    const available = [...new Set(preferences.availableReminderTimes)].sort((a, b) => b - a);
    return {
      ...preferences,
      availableReminderTimes: available,
      reminderTimes: available.filter((minutes) => preferences.reminderTimes.includes(minutes)),
    };
  }) satisfies z.ZodType<NotificationPreferences>;

export const clearResultSchema = z.object({
  deleted: z.number().int().nonnegative(),
  unreadCount: z.number().int().nonnegative(),
}) satisfies z.ZodType<ClearResult>;

const countSchema = z.object({ count: z.number().int().nonnegative() });
const idSchema = z.object({ id: z.string().min(1) });
export const testPushSchema = z.object({ sent: z.number().int().nonnegative() });

/** `?cursor=…&limit=…` for a page of notifications. */
export function listSearch(options: { cursor?: string | null; limit?: number } = {}): string {
  const params = new URLSearchParams();
  if (options.cursor) params.set('cursor', options.cursor);
  params.set('limit', String(options.limit ?? NOTIFICATIONS_PAGE_SIZE));
  return `?${params.toString()}`;
}

/** `/notifications/<id>`, with the id escaped. */
export function notificationPath(id: string): string {
  return `${NOTIFICATIONS_ENDPOINTS.list}/${encodeURIComponent(id)}`;
}

/** `/notifications?upTo=…` for "Clear all" (plain `/notifications` clears every one). */
export function clearPath(upTo?: string): string {
  if (!upTo) return NOTIFICATIONS_ENDPOINTS.list;
  return `${NOTIFICATIONS_ENDPOINTS.list}?${new URLSearchParams({ upTo }).toString()}`;
}

/** The API says it isn't theirs or is already deleted: either way it is gone. */
export function isAlreadyGone(error: unknown): boolean {
  return (
    isApiError(error) && error.status === 404 && error.code === NOTIFICATIONS_ERROR_CODES.notFound
  );
}

export function createHttpNotificationsApi(baseUrl: string): NotificationsApi {
  const call = <T>(
    path: string,
    schema: z.ZodType<T> | null,
    init: {
      method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
      body?: unknown;
      keepalive?: boolean;
    } = {},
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
    remove: async (id, { keepalive = false } = {}) => {
      try {
        // The access token stays in memory: keepalive only lets the request outlive the page.
        await call(notificationPath(id), null, { method: 'DELETE', keepalive });
      } catch (error: unknown) {
        if (!isAlreadyGone(error)) throw error;
      }
    },
    clear: ({ upTo } = {}) => call(clearPath(upTo), clearResultSchema, { method: 'DELETE' }),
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
    sendTestPush: (endpoint) =>
      call(NOTIFICATIONS_ENDPOINTS.testPush, testPushSchema, {
        method: 'POST',
        body: endpoint ? { endpoint } : {},
      }),
  };
}
