'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useSyncExternalStore } from 'react';

import type { PresenceWords } from './presence-status';

const MINUTE_MS = 60_000;

/** The "Presence" messages as the pure helpers take them. */
export function usePresenceWords(): PresenceWords {
  const t = useTranslations('Presence');
  return useMemo(
    () => ({
      online: t('online'),
      offline: t('offline'),
      lastSeen: (when: string) => t('lastSeen', { when }),
      onlineLabel: (name: string) => t('onlineLabel', { name }),
      offlineLabel: (name: string) => t('offlineLabel', { name }),
      lastSeenLabel: (name: string, when: string) => t('lastSeenLabel', { name, when }),
    }),
    [t],
  );
}

// One shared minute tick: every "Last seen" text refreshes together, and only the components
// showing one re-render (not the lists around them).
let minute = Math.floor(Date.now() / MINUTE_MS);
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;

function schedule(): void {
  timer = setTimeout(
    () => {
      minute = Math.floor(Date.now() / MINUTE_MS);
      for (const listener of listeners) listener();
      schedule();
    },
    MINUTE_MS - (Date.now() % MINUTE_MS),
  );
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (timer === null) schedule();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
}

const currentMinute = () => {
  // A tab woken from sleep catches up straight away.
  const actual = Math.floor(Date.now() / MINUTE_MS);
  if (actual !== minute) minute = actual;
  return minute;
};

/** Now, to the minute: re-renders the caller once a minute while it is shown. */
export function useMinuteNow(): number {
  return useSyncExternalStore(subscribe, currentMinute, currentMinute) * MINUTE_MS;
}
