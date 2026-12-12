'use client';

import { useEffect, useRef } from 'react';

import { getRealtimeUrl } from '@/config/env';
import { refreshSession } from '@/features/authentication/session/session-manager';
import { useSessionStore } from '@/features/authentication/session/session-store';

import { subscribeAdminEvent, type AdminEventName, type AdminEventPayload } from './admin-events';
import { connectAdminSocket } from './admin-socket';

/**
 * Keeps one /admin socket open while the administrator is signed in. Without
 * NEXT_PUBLIC_WS_URL there is no socket and screens rely on their refresh timers.
 */
export function useAdminRealtimeConnection(enabled: boolean): void {
  useEffect(() => {
    const url = getRealtimeUrl();
    if (!enabled || !url) return undefined;
    return connectAdminSocket({
      url,
      getToken: () => useSessionStore.getState().accessToken,
      refreshToken: async () => {
        const result = await refreshSession();
        return result.ok ? result.session.accessToken : null;
      },
    });
  }, [enabled]);
}

/** Runs `handler` for every matching /admin event while `enabled`. */
export function useAdminRealtimeEvent<E extends AdminEventName>(
  name: E,
  handler: (payload: AdminEventPayload<E>) => void,
  enabled = true,
): void {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => {
    if (!enabled) return undefined;
    return subscribeAdminEvent(name, (payload) => latest.current(payload));
  }, [name, enabled]);
}
