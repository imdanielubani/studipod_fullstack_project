import type { CantMessageReason, DeliveryStatus } from './messaging.constants';

// Pure rules for Messages: ticks, who can write and what counts as unread.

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
  /** They are partners now. */
  readonly connected: boolean;
}

/**
 * Why the person can't write here, or null when they can. A block reads as "unavailable"
 * for both people, so the blocked person never learns they were blocked.
 */
export function cantMessageReason(check: WriteCheck): CantMessageReason | null {
  if (check.restricted) return 'restricted';
  if (check.blockedEitherWay || !check.partnerActive) return 'unavailable';
  if (!check.connected) return 'notConnected';
  return null;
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
