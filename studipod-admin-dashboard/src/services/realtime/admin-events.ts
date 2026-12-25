import { z } from 'zod';

/**
 * Events the /admin Socket.IO namespace sends. They are delivery hints only: screens
 * re-sync over REST. Payloads carry ids and counts, never content. Anything that
 * doesn't match the schema is ignored.
 */
export const ADMIN_EVENT_SCHEMAS = {
  'moderation:summary': z.object({ open: z.number().int().nonnegative() }),
  'notifications:failed': z.object({ deliveryId: z.string() }),
  'groups:summary': z.object({ openReports: z.number().int().nonnegative() }),
  /** Tickets open, unanswered and unassigned (the Support badge). tickets.view only. */
  'support:summary': z.object({ waitingFirstReply: z.number().int().nonnegative() }),
  /** Reported feed items waiting for an administrator (the Feed badge). feed.view only. */
  'feed:summary': z.object({ waiting: z.number().int().nonnegative() }),
  /** A notice arrived in this administrator's bell. */
  'admin-notifications:new': z.object({
    id: z.string(),
    unreadCount: z.number().int().nonnegative(),
  }),
  /** Notices were read in another tab. */
  'admin-notifications:read': z.object({ unreadCount: z.number().int().nonnegative() }),
} as const;

export type AdminEventName = keyof typeof ADMIN_EVENT_SCHEMAS;
export type AdminEventPayload<E extends AdminEventName> = z.infer<(typeof ADMIN_EVENT_SCHEMAS)[E]>;
export const ADMIN_EVENT_NAMES = Object.keys(ADMIN_EVENT_SCHEMAS) as AdminEventName[];

type Listener<E extends AdminEventName> = (payload: AdminEventPayload<E>) => void;

const listeners = new Map<AdminEventName, Set<Listener<AdminEventName>>>();

/** Listens for one /admin event; returns the function that stops listening. */
export function subscribeAdminEvent<E extends AdminEventName>(
  name: E,
  listener: Listener<E>,
): () => void {
  const set = listeners.get(name) ?? new Set();
  set.add(listener as Listener<AdminEventName>);
  listeners.set(name, set);
  return () => {
    set.delete(listener as Listener<AdminEventName>);
  };
}

/** Passes a received event to its listeners once its payload checks out. */
export function emitAdminEvent(name: AdminEventName, payload: unknown): boolean {
  const parsed = ADMIN_EVENT_SCHEMAS[name].safeParse(payload);
  if (!parsed.success) return false;
  listeners.get(name)?.forEach((listener) => listener(parsed.data));
  return true;
}
