'use client';

import { useEffect, useEffectEvent } from 'react';

import type { RealtimeEvent, RealtimeNamespace, RealtimePayload } from './events';
import type { RealtimeStatus } from './realtime-client';
import { subscribeRealtime, useRealtimeStatusStore } from './realtime-hub';

/** Runs `handler` for each `event` while the component is mounted (the latest handler wins). */
export function useRealtime<E extends RealtimeEvent>(
  event: E,
  handler: (payload: RealtimePayload<E>) => void,
): void {
  const onEvent = useEffectEvent(handler);
  useEffect(() => subscribeRealtime(event, (payload) => onEvent(payload)), [event]);
}

/** The connection status of one namespace (`off` when this build or session has no socket). */
export function useRealtimeStatus(namespace: RealtimeNamespace): RealtimeStatus {
  return useRealtimeStatusStore((state) => state.statuses[namespace]);
}

/** Whether events are arriving on `namespace` right now. */
export function useIsRealtimeConnected(namespace: RealtimeNamespace): boolean {
  return useRealtimeStatus(namespace) === 'connected';
}

/**
 * Runs `onRestored` when a namespace connects again after it was lost, so screens load what
 * changed while no events could arrive. The first connection does nothing.
 */
export function useRealtimeRestored(namespace: RealtimeNamespace, onRestored: () => void): void {
  const run = useEffectEvent(onRestored);
  useEffect(() => {
    let wasLost = false;
    return useRealtimeStatusStore.subscribe((state, previous) => {
      const status = state.statuses[namespace];
      const before = previous.statuses[namespace];
      if (before === 'connected' && status === 'disconnected') wasLost = true;
      if (status === 'off') wasLost = false;
      if (status === 'connected' && before !== 'connected' && wasLost) {
        wasLost = false;
        run();
      }
    });
  }, [namespace]);
}
