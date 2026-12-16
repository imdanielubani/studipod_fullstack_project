'use client';

import { useQueryClient } from '@tanstack/react-query';
import type { Route } from 'next';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useEffectEvent } from 'react';

import { notify } from '@/components/ui/toast';
import { useRealtime } from '@/lib/realtime';
import { useSessionStore } from '@/stores/session-store';

import { notificationsApi, notificationsKeys } from '../hooks/use-notifications';
import { clearAppBadge, showAppBadge } from '../lib/app-badge';
import { useNotificationsBadge } from '../lib/notifications-badge';
import { POPUP_LOOKUP_LIMIT, popupFor } from '../lib/popup';
import { rememberPushKey, resyncPush } from '../lib/web-push';

/** The app waits this long after opening before sending the push subscription again. */
export const PUSH_RESYNC_DELAY_MS = 3_000;
/** It sends it at most this often (a reload or a new tab doesn't send it again). */
export const PUSH_RESYNC_MIN_GAP_MS = 10 * 60_000;
/** What the service worker posts after it renewed the subscription (sw.ts). */
export const PUSH_RENEWED_MESSAGE = 'studipod:push-renewed';

let lastResyncAt = Number.NEGATIVE_INFINITY;

/** Tests only: forget when the subscription was last sent. */
export function resetPushResync(): void {
  lastResyncAt = Number.NEGATIVE_INFINITY;
}

/**
 * Mounted once by the app frame, beside NotificationsSync: the pop-up for a notification that
 * arrives while StudiPod is on screen, the unread number on the app icon, and this browser's
 * push subscription sent to the API again on every start (it may have been renewed).
 */
export function NotificationsLive() {
  useNotificationPopups();
  useAppIconBadge();
  usePushResync();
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
        title: popup.title,
        description: popup.body,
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

/**
 * Sends this browser's push subscription to the API shortly after the app opens (debounced,
 * at most every ten minutes) and straight away when the service worker renewed it. It also
 * keeps the public key where the worker can renew the subscription itself.
 */
function usePushResync() {
  const queryClient = useQueryClient();
  const candidateId = useSessionStore((state) => state.session?.candidate.id ?? null);

  const resync = useEffectEvent(async (force: boolean) => {
    const now = Date.now();
    if (!force && now - lastResyncAt < PUSH_RESYNC_MIN_GAP_MS) return;
    lastResyncAt = now;
    try {
      const api = await notificationsApi();
      if (!(await resyncPush(api))) return;
      const preferences = await queryClient.ensureQueryData({
        queryKey: notificationsKeys.preferences,
        queryFn: () => api.preferences(),
      });
      if (preferences.push.publicKey) await rememberPushKey(preferences.push.publicKey);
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
