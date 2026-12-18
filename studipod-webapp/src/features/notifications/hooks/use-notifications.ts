'use client';

import {
  infiniteQueryOptions,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useEffect } from 'react';

import { useIsRealtimeConnected, useRealtime, useRealtimeRestored } from '@/lib/realtime';

import {
  loadNotificationsApi,
  NOTIFICATIONS_PAGE_SIZE,
  type NotificationPreferences,
  type NotificationsApi,
  type PreferencesChange,
} from '../api';
import {
  markFeedRead,
  removeFromFeed,
  unreadAmong,
  unreadWithoutPending,
  type Feed,
} from '../lib/feed';
import { useNotificationsBadge } from '../lib/notifications-badge';
import { usePendingDeletes } from '../lib/pending-deletes';

export const notificationsKeys = {
  all: ['notifications'] as const,
  feed: ['notifications', 'feed'] as const,
  unread: ['notifications', 'unread'] as const,
  preferences: ['notifications', 'preferences'] as const,
  /** Push in this browser (no request: read from the browser itself). */
  browserPush: ['notifications', 'browser-push'] as const,
};

/**
 * How often the bell checks for new notifications while the page is visible: every minute
 * without a socket; with one, events update it and a slow check is only a safety net.
 */
export const NOTIFICATIONS_POLL_MS = { polling: 60_000, live: 5 * 60_000 } as const;

export function notificationsPollMs(isSocketConnected: boolean): number {
  return isSocketConnected ? NOTIFICATIONS_POLL_MS.live : NOTIFICATIONS_POLL_MS.polling;
}

export const notificationsApi = (): Promise<NotificationsApi> => loadNotificationsApi();

function useNotificationsPollMs(): number {
  return notificationsPollMs(useIsRealtimeConnected('/notifications'));
}

/** How many notifications are unread: the bell's dot. */
export function useUnreadNotifications() {
  const pollMs = useNotificationsPollMs();
  return useQuery({
    queryKey: notificationsKeys.unread,
    queryFn: async () => (await notificationsApi()).unreadCount(),
    refetchInterval: pollMs,
    refetchIntervalInBackground: false,
    retry: 1,
  });
}

/**
 * The unread count to show (the bell, the app icon, "Mark all as read", the page's summary):
 * the API's count without unread notifications that were just deleted and wait for Undo, so
 * it drops at once and comes back on Undo or when the delete fails. Null until the API
 * answers. Reads the list the bell or the page already loads (no request of its own).
 */
export function useUnreadCount(): number | null {
  const unread = useUnreadNotifications();
  const feed = useNotificationsFeed({ enabled: false });
  const pending = usePendingDeletes((state) => state.pending);
  return unreadWithoutPending(unread.data ?? null, feed.data, Object.keys(pending));
}

/** Whether anything is unread (the bell's dot), as NotificationsSync last heard. */
export function useHasUnreadNotifications(): boolean {
  return useNotificationsBadge((state) => (state.unreadCount ?? 0) > 0);
}

/** Notifications, newest first, 20 at a time ("Show older notifications" loads the next 20). */
export function notificationsFeedOptions() {
  return infiniteQueryOptions({
    queryKey: notificationsKeys.feed,
    queryFn: async ({ pageParam }) =>
      (await notificationsApi()).list({ cursor: pageParam, limit: NOTIFICATIONS_PAGE_SIZE }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    retry: 1,
  });
}

export function useNotificationsFeed({ enabled = true }: { enabled?: boolean } = {}) {
  const queryClient = useQueryClient();
  const pollMs = useNotificationsPollMs();
  const query = useInfiniteQuery({
    ...notificationsFeedOptions(),
    refetchInterval: pollMs,
    enabled,
  });

  // Every page carries the unread count: the bell follows the newest answer.
  const latestCount = query.data?.pages[0]?.unreadCount;
  useEffect(() => {
    if (latestCount !== undefined) queryClient.setQueryData(notificationsKeys.unread, latestCount);
  }, [latestCount, query.dataUpdatedAt, queryClient]);

  return query;
}

/** The bell's count, never below zero. */
export function setUnread(queryClient: QueryClient, count: number) {
  queryClient.setQueryData(notificationsKeys.unread, Math.max(0, count));
}

/**
 * Marks notifications read (all of them without ids). The rows and the bell update at once;
 * the API's answer then replaces them.
 */
export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids?: readonly string[]) => (await notificationsApi()).markRead(ids),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: notificationsKeys.feed });
      const feed = queryClient.getQueryData<Feed>(notificationsKeys.feed);
      const unread = queryClient.getQueryData<number>(notificationsKeys.unread);
      const dropped = ids ? unreadAmong(feed, ids) : (unread ?? 0);
      queryClient.setQueryData<Feed>(notificationsKeys.feed, (current) =>
        markFeedRead(current, ids),
      );
      if (unread !== undefined) setUnread(queryClient, unread - dropped);
      return { feed, unread };
    },
    onError: (_error, _ids, context) => {
      if (!context) return;
      queryClient.setQueryData(notificationsKeys.feed, context.feed);
      if (context.unread !== undefined) setUnread(queryClient, context.unread);
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: notificationsKeys.feed }),
        queryClient.invalidateQueries({ queryKey: notificationsKeys.unread }),
      ]);
    },
  });
}

/**
 * Notification events: a new one (or a message notification updated) moves the bell's count
 * and loads the list again; read elsewhere (another tab or device) does the same. Deleted
 * elsewhere: those rows go at once (all of them for "Clear all") and the list loads again.
 */
export function useNotificationsRealtime() {
  const queryClient = useQueryClient();
  const refreshFeed = () =>
    void queryClient.invalidateQueries({ queryKey: notificationsKeys.feed });

  useRealtime('notification:created', ({ unreadCount }) => {
    setUnread(queryClient, unreadCount);
    refreshFeed();
  });
  useRealtime('notification:read', ({ unreadCount }) => {
    setUnread(queryClient, unreadCount);
    refreshFeed();
  });
  useRealtime('notification:deleted', ({ ids, unreadCount }) => {
    setUnread(queryClient, unreadCount);
    if (ids) {
      queryClient.setQueryData<Feed>(notificationsKeys.feed, (current) =>
        removeFromFeed(current, ids),
      );
    }
    refreshFeed();
  });
  useRealtimeRestored('/notifications', () => {
    refreshFeed();
    void queryClient.invalidateQueries({ queryKey: notificationsKeys.unread });
  });
}

export function preferencesOptions() {
  return queryOptions({
    queryKey: notificationsKeys.preferences,
    queryFn: async () => (await notificationsApi()).preferences(),
    retry: 1,
  });
}

export function usePreferences({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ ...preferencesOptions(), enabled });
}

/** What a change would look like, so a switch moves before the API answers. */
export function previewChange(
  preferences: NotificationPreferences,
  change: PreferencesChange,
): NotificationPreferences {
  return {
    ...preferences,
    groups: preferences.groups.map((entry) => {
      const patch = change.groups?.find((item) => item.group === entry.group);
      return patch && entry.canChange
        ? { ...entry, email: patch.email ?? entry.email, push: patch.push ?? entry.push }
        : entry;
    }),
    quietHours: change.quietHours === undefined ? preferences.quietHours : change.quietHours,
    reminderTimes:
      change.reminderTimes === undefined
        ? preferences.reminderTimes
        : preferences.availableReminderTimes.filter((minutes) =>
            change.reminderTimes?.includes(minutes),
          ),
    groupDigest: change.groupDigest ?? preferences.groupDigest,
  };
}

/** Saves a preferences change; it shows at once and is put back if the API refuses it. */
export function useUpdatePreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (change: PreferencesChange) =>
      (await notificationsApi()).updatePreferences(change),
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey: notificationsKeys.preferences });
      const previous = queryClient.getQueryData<NotificationPreferences>(
        notificationsKeys.preferences,
      );
      if (previous) {
        queryClient.setQueryData(notificationsKeys.preferences, previewChange(previous, change));
      }
      return { previous };
    },
    onError: (_error, _change, context) => {
      if (context?.previous) {
        queryClient.setQueryData(notificationsKeys.preferences, context.previous);
      }
    },
    onSuccess: (preferences) => {
      queryClient.setQueryData(notificationsKeys.preferences, preferences);
    },
  });
}
