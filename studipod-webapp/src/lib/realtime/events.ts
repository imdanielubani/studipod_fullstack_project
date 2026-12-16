import { z } from 'zod';

/**
 * Socket.IO events from the StudiPod gateway (studipod-backend `src/websocket/events`). They are
 * delivery hints only: each one says what changed (ids only) and the screens load it again
 * over REST.
 */
export const REALTIME_NAMESPACES = ['/chat', '/notifications'] as const;
export type RealtimeNamespace = (typeof REALTIME_NAMESPACES)[number];

const id = z.string().min(1);
const count = z.number().int().nonnegative();

const messageChange = z.object({ conversationId: id, messageId: id });

export const REALTIME_EVENT_SCHEMAS = {
  'message:created': messageChange,
  'message:updated': messageChange,
  'conversation:updated': z.object({ conversationId: id }),
  /** Someone's online status (or what you may see of it) changed: reload the list. */
  'presence:updated': z.object({ userId: id }),
  /** The other person is typing in this conversation. */
  typing: z.object({ conversationId: id }),
  'notification:created': z.object({ id, unreadCount: count }),
  'notification:read': z.object({ unreadCount: count }),
  /** Deleted elsewhere: these ids, or null after "Clear all". */
  'notification:deleted': z.object({ ids: z.array(id).nullable(), unreadCount: count }),
  'session:updated': z.object({ sessionId: id }),
  'standing:updated': z.object({}),
} as const;

export type RealtimeEvent = keyof typeof REALTIME_EVENT_SCHEMAS;
export type RealtimePayload<E extends RealtimeEvent> = z.infer<(typeof REALTIME_EVENT_SCHEMAS)[E]>;

/** The namespace each event arrives on. */
export const EVENT_NAMESPACE: Record<RealtimeEvent, RealtimeNamespace> = {
  'message:created': '/chat',
  'message:updated': '/chat',
  'conversation:updated': '/chat',
  'presence:updated': '/chat',
  typing: '/chat',
  'notification:created': '/notifications',
  'notification:read': '/notifications',
  'notification:deleted': '/notifications',
  'session:updated': '/notifications',
  'standing:updated': '/notifications',
};

/** The one event the webapp sends: "I'm typing in this conversation" (/chat). */
export const CLIENT_TYPING_EVENT = 'typing';

export function isRealtimeEvent(name: string): name is RealtimeEvent {
  return Object.hasOwn(REALTIME_EVENT_SCHEMAS, name);
}

/** The payload when it has the expected shape, else null (an unexpected payload is ignored). */
export function parseRealtimePayload<E extends RealtimeEvent>(
  event: E,
  payload: unknown,
): RealtimePayload<E> | null {
  const parsed = REALTIME_EVENT_SCHEMAS[event].safeParse(payload ?? {});
  return parsed.success ? (parsed.data as RealtimePayload<E>) : null;
}
