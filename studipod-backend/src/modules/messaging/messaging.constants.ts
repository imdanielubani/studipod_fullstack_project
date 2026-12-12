// Webapp Messages: one-to-one conversations between partners.

export const CONVERSATION_FILTERS = ['all', 'unread', 'archived'] as const;
export type ConversationFilter = (typeof CONVERSATION_FILTERS)[number];

export const DELIVERY_STATUSES = ['sent', 'delivered', 'seen'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const CANT_MESSAGE_REASONS = ['notConnected', 'unavailable', 'restricted'] as const;
export type CantMessageReason = (typeof CANT_MESSAGE_REASONS)[number];

export const MESSAGING_RULES = {
  textMax: 2000,
  /** Messages one person may send per minute. */
  sendPerMinute: 30,
  minuteMs: 60_000,
  defaultPageSize: 50,
  maxPageSize: 100,
  /** Search across every conversation: words of 2 to 100 characters, 20 matches a page. */
  searchMin: 2,
  searchMax: 100,
  searchPageSize: 20,
} as const;

export const MESSAGES_ERROR_CODES = {
  notFound: 'messages.not_found',
  notAllowed: 'messages.not_allowed',
  restricted: 'messages.restricted',
  rateLimited: 'messages.rate_limited',
} as const;
