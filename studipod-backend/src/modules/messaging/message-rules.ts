import type { CantMessageReason, DeliveryStatus, MessagePolicyValue } from './messaging.constants';

// Pure rules for Messages: ticks, who can write, message requests and what counts as unread.

export function deliveryStatus(message: {
  deliveredAt: Date | null;
  seenAt: Date | null;
}): DeliveryStatus {
  if (message.seenAt) return 'seen';
  if (message.deliveredAt) return 'delivered';
  return 'sent';
}

export interface WriteCheck {
  /** The writer has a running messaging restriction. */
  readonly restricted: boolean;
  /** Either person blocked the other. */
  readonly blockedEitherWay: boolean;
  /** The other person's account is active. */
  readonly partnerActive: boolean;
  /** They are partners now, or one accepted the other's message request. */
  readonly connected: boolean;
  /** A message request waiting between them, as this person sees it. */
  readonly request?: RequestCheck | null;
}

export interface RequestCheck {
  /** This person sent it (they still see it waiting after it was deleted). */
  readonly fromMe: boolean;
  /** Its one message has been sent. */
  readonly isSent: boolean;
  /** The other person's setting lets this person send them a request. */
  readonly isAllowed: boolean;
}

/**
 * Why the person can't write here, or null when they can. A block reads as "unavailable"
 * for both people, so the blocked person never learns they were blocked. A request allows
 * its one message; after that both wait for the answer ("requestPending").
 */
export function cantMessageReason(check: WriteCheck): CantMessageReason | null {
  if (check.restricted) return 'restricted';
  if (check.blockedEitherWay || !check.partnerActive) return 'unavailable';
  if (check.connected) return null;
  const request = check.request;
  if (!request) return 'notConnected';
  if (request.fromMe && !request.isSent) return request.isAllowed ? null : 'notConnected';
  return 'requestPending';
}

/** A message request as one member sees it; null when there's none or it was answered yes. */
export type RequestState = 'sent' | 'received' | 'declined' | null;

export function requestState(
  conversation: {
    readonly requesterId: string | null;
    readonly requestedAt: Date | null;
    readonly acceptedAt: Date | null;
    readonly declinedAt: Date | null;
  },
  userId: string,
  isPartner: boolean,
): RequestState {
  // Partners (who became partners later, too) simply talk.
  if (isPartner || !conversation.requesterId || conversation.acceptedAt) return null;
  // The requester is never told it was deleted: it stays "sent" for them.
  if (conversation.requesterId === userId) return 'sent';
  // The other person sees nothing until its message is sent.
  if (!conversation.requestedAt) return null;
  return conversation.declinedAt ? 'declined' : 'received';
}

/**
 * Whether someone's "Who can message you" lets a non-partner send them a request. Study
 * groups don't exist yet, so nobody shares one.
 */
export function policyAllowsRequest(
  policy: MessagePolicyValue,
  shared: { readonly studyGroup: boolean },
): boolean {
  if (policy === 'everyone') return true;
  if (policy === 'partnersGroups') return shared.studyGroup;
  return false;
}

/** Messages from the other person after the last read count as unread. */
export function unreadCount(
  incoming: readonly { createdAt: Date }[],
  lastReadAt: Date | null,
): number {
  if (!lastReadAt) return incoming.length;
  return incoming.filter((message) => message.createdAt > lastReadAt).length;
}

/** Trimmed text, or null when it is empty or too long. */
export function cleanText(text: string, max: number): string | null {
  const trimmed = text.trim();
  return trimmed.length === 0 || trimmed.length > max ? null : trimmed;
}
