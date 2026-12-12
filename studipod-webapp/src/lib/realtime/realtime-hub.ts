import { create } from 'zustand';

import {
  isRealtimeEvent,
  parseRealtimePayload,
  REALTIME_NAMESPACES,
  type RealtimeEvent,
  type RealtimeNamespace,
  type RealtimePayload,
} from './events';
import {
  createRealtimeConnection,
  type CreateSocket,
  type RealtimeConnection,
  type RealtimeStatus,
} from './realtime-client';

type StatusState = { statuses: Record<RealtimeNamespace, RealtimeStatus> };

const ALL_OFF: Record<RealtimeNamespace, RealtimeStatus> = {
  '/chat': 'off',
  '/notifications': 'off',
};

/** Each namespace's connection status, for the screens that poll less while connected. */
export const useRealtimeStatusStore = create<StatusState>()(() => ({ statuses: ALL_OFF }));

type Handler = (payload: unknown) => void;
const handlers = new Map<RealtimeEvent, Set<Handler>>();

/** Calls `handler` for every `event` until the returned function is called. */
export function subscribeRealtime<E extends RealtimeEvent>(
  event: E,
  handler: (payload: RealtimePayload<E>) => void,
): () => void {
  const listeners = handlers.get(event) ?? new Set<Handler>();
  const wrapped: Handler = (payload) => handler(payload as RealtimePayload<E>);
  listeners.add(wrapped);
  handlers.set(event, listeners);
  return () => {
    listeners.delete(wrapped);
  };
}

/** Hands an event from a socket to its subscribers (unknown events and payloads are ignored). */
export function dispatchRealtime(event: string, payload: unknown): void {
  if (!isRealtimeEvent(event)) return;
  const parsed = parseRealtimePayload(event, payload);
  if (parsed === null) return;
  for (const handler of handlers.get(event) ?? []) handler(parsed);
}

export type StartRealtimeOptions = {
  url: string;
  getToken: () => string | null;
  renewToken: () => Promise<string | null>;
  createSocket?: CreateSocket;
};

const open = new Map<RealtimeNamespace, RealtimeConnection>();

/** Sends an event on a namespace while its socket is connected (dropped otherwise). */
export function sendRealtime(namespace: RealtimeNamespace, event: string, payload: object): void {
  open.get(namespace)?.send(event, payload);
}

/** Connects every namespace (one socket each); the returned function closes them all. */
export function startRealtime(options: StartRealtimeOptions): () => void {
  const connections = REALTIME_NAMESPACES.map((namespace) => {
    const connection = createRealtimeConnection({
      ...options,
      namespace,
      onStatus: (status) =>
        useRealtimeStatusStore.setState((state) => ({
          statuses: { ...state.statuses, [namespace]: status },
        })),
      onEvent: dispatchRealtime,
    });
    open.set(namespace, connection);
    return [namespace, connection] as const;
  });
  return () => {
    for (const [namespace, connection] of connections) {
      if (open.get(namespace) === connection) open.delete(namespace);
      connection.close();
    }
    useRealtimeStatusStore.setState({ statuses: ALL_OFF });
  };
}
