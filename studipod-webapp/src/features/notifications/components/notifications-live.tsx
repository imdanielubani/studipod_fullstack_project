'use client';

import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { Route } from 'next';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useEffectEvent } from 'react';

import { notify } from '@/components/ui/toast';
import { useRealtime } from '@/lib/realtime';
import { useSessionStore } from '@/stores/session-store';

import type { NotificationsApi } from '../api';
import { useFlushDeletesOnLeave } from '../hooks/use-delete-notifications';
import { notificationsApi, notificationsKeys } from '../hooks/use-notifications';
import { clearAppBadge, showAppBadge } from '../lib/app-badge';
import { useNotificationsBadge } from '../lib/notifications-badge';
import { POPUP_LOOKUP_LIMIT, popupFor } from '../lib/popup';
import { resetPushRestore, usePushRestore } from '../lib/push-restore';
import { browserPushState, rememberPushKey, restorePush, resyncPush } from '../lib/web-push';
import { formatClocksInText } from '@/lib/utilities/clock';
import { formatDatesInText } from '@/lib/utilities/date-text';

/** The app waits this long after opening before sending the push subscription again. */
export const PUSH_RESYNC_DELAY_MS = 3_000;
/** It sends it at most this often (a reload or a new tab doesn't send it again). */
export const PUSH_RESYNC_MIN_GAP_MS = 10 * 60_000;
/** What the service worker posts after it renewed the subscription (sw.ts). */
export const PUSH_RENEWED_MESSAGE = 'studipod:push-renewed';

/** When this page last sent the subscription, and for whom (another sign-in sends it again). */
let lastResync: { candidateId: string | null; at: number } = {
  candidateId: null,
  at: Number.NEGATIVE_INFINITY,
};

/** One restore per candidate at a time (React may run the effect twice in development). */
let restoring: { candidateId: string; done: Promise<void> } | null = null;

function markPushSent(candidateId: string, at: number = Date.now()): void {
  lastResync = { candidateId, at };
}

/** Tests only: forget when the subscription was last sent, and any restore in progress. */
export function resetPushResync(): void {
  lastResync = { candidateId: null, at: Number.NEGATIVE_INFINITY };
  restoring = null;
  resetPushRestore();
}

/**
 * Mounted once by the app frame, beside NotificationsSync: the pop-up for a notification that
 * arrives while StudiPod is on screen, the unread number on the app icon, this browser's push
 * subscription sent to the API again on every start (it may have been renewed) or brought
 * back after signing in, and deletes still in their Undo time sent when the tab goes.
 */
export function NotificationsLive() {
  useNotificationPopups();
  useAppIconBadge();
  usePushResync();
  useFlushDeletesOnLeave();
  return null;
}

/** A toast with the notification's title and text; its Open link goes to the notification. */
function useNotificationPopups() {
  const t = useTranslations('Notifications.Popup');
  const router = useRouter();
  const pathname = usePathname();

  useRealtime('notification:created', ({ id }) => {
    if (document.visibilityState !== 'visible') return;
    void (async () => {
      let items;
      try {
        items = (await (await notificationsApi()).list({ limit: POPUP_LOOKUP_LIMIT })).items;
      } catch {
        return; // The bell still shows it; a pop-up isn't worth an error.
      }
      const popup = popupFor(
        items.find((item) => item.id === id),
        { pathname, isVisible: document.visibilityState === 'visible' },
      );
      if (!popup) return;
      notify.info({
        id: `notification-${popup.id}`,
        icon: 'bell',
        title: formatDatesInText(formatClocksInText(popup.title)),
        description: popup.body ? formatDatesInText(formatClocksInText(popup.body)) : popup.body,
        dismissLabel: t('dismiss'),
        action: { label: t('open'), onClick: () => router.push(popup.href as Route) },
      });
    })();
  });
}

/** The unread count on the installed app's icon; cleared when the session ends. */
function useAppIconBadge() {
  const unread = useNotificationsBadge((state) => state.unreadCount);
  useEffect(() => {
    // Unknown until the API answers: keep what the service worker last set.
    if (unread !== null) void showAppBadge(unread);
  }, [unread]);
  useEffect(
    () => () => {
      if (!useSessionStore.getState().session) void clearAppBadge();
    },
    [],
  );
}

/** The API's public key for push, or null when push is off on the API. */
async function pushPublicKey(
  queryClient: QueryClient,
  api: NotificationsApi,
): Promise<string | null> {
  const preferences = await queryClient.ensureQueryData({
    queryKey: notificationsKeys.preferences,
    queryFn: () => api.preferences(),
  });
  return preferences.push.isAvailable ? preferences.push.publicKey : null;
}

/**
 * Signing in (any way, and a restored session on opening the app) in a browser that already
 * allows StudiPod's notifications: when log out removed the subscription, subscribe again
 * without asking and send it to the API, linked to the new session. Settles the restore for
 * the "Turn on notifications" banner either way, once the browser's push state is current.
 */
function usePushRestoreOnSignIn(candidateId: string | null) {
  const queryClient = useQueryClient();

  const restore = useEffectEvent((id: string): Promise<void> => {
    if (restoring?.candidateId === id) return restoring.done;
    const done = (async () => {
      try {
        const api = await notificationsApi();
        const result = await restorePush(api, () => pushPublicKey(queryClient, api));
        if (result === 'subscribed') {
          markPushSent(id);
          const key = await pushPublicKey(queryClient, api);
          if (key) await rememberPushKey(key);
        }
        if (result !== 'unsupported' && result !== 'notAllowed') {
          queryClient.setQueryData(notificationsKeys.browserPush, await browserPushState());
        }
      } catch {
        // Settings › Notifications and the banner still offer Turn on.
      } finally {
        if (restoring?.candidateId === id) restoring = null;
        usePushRestore.getState().settle(id);
      }
    })();
    restoring = { candidateId: id, done };
    return done;
  });

  useEffect(() => {
    if (!candidateId) return undefined;
    void restore(candidateId);
    return () => {
      // Signed out (or someone else signs in next): the next sign-in waits for its own restore.
      if (usePushRestore.getState().settledFor === candidateId) resetPushRestore();
    };
  }, [candidateId]);
}

/**
 * Sends this browser's push subscription to the API shortly after the app opens (debounced,
 * at most every ten minutes for the same candidate) and straight away when the service worker
 * renewed it. It also keeps the public key where the worker can renew the subscription itself.
 */
function usePushResync() {
  const queryClient = useQueryClient();
  const candidateId = useSessionStore((state) => state.session?.candidate.id ?? null);
  usePushRestoreOnSignIn(candidateId);

  const resync = useEffectEvent(async (force: boolean) => {
    if (!candidateId) return;
    const now = Date.now();
    const isSameCandidate = lastResync.candidateId === candidateId;
    if (!force && isSameCandidate && now - lastResync.at < PUSH_RESYNC_MIN_GAP_MS) return;
    markPushSent(candidateId, now);
    try {
      const api = await notificationsApi();
      if (!(await resyncPush(api))) return;
      const publicKey = await pushPublicKey(queryClient, api);
      if (publicKey) await rememberPushKey(publicKey);
    } catch {
      // Tried again on the next start; push keeps working with what the API has.
    }
  });

  useEffect(() => {
    if (!candidateId) return;
    const timer = window.setTimeout(() => void resync(false), PUSH_RESYNC_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [candidateId]);

  useEffect(() => {
    if (!candidateId || typeof navigator === 'undefined' || !navigator.serviceWorker) return;
    const worker = navigator.serviceWorker;
    const onMessage = (event: MessageEvent) => {
      const data: unknown = event.data;
      if (
        typeof data === 'object' &&
        data !== null &&
        (data as { type?: unknown }).type === PUSH_RENEWED_MESSAGE
      ) {
        void resync(true);
      }
    };
    worker.addEventListener('message', onMessage);
    return () => worker.removeEventListener('message', onMessage);
  }, [candidateId]);
}
