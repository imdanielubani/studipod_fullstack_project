import { presenceStatusOf, type PresenceStatus } from '@/lib/presence/presence-status';

import type { PresenceFields } from '../api/contract';

/**
 * Someone's status on Find partners (cards, profile, My partners, Requests) and Home, from
 * the API's fields, read the way Messages reads its own: online, offline with when they were
 * last seen (or plain "Offline"), or null when they or you hide it.
 */
export function partnerPresence(person: PresenceFields): PresenceStatus {
  return presenceStatusOf({
    visible: person.presenceVisible,
    isOnline: person.isOnline,
    lastSeenAt: person.lastSeenAt,
  });
}
