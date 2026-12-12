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
  /** The sender can change a message's text for 15 minutes after sending it. */
  editWindowMs: 15 * 60_000,
  /** The sender can delete a message for everyone for 24 hours after sending it. */
  deleteForEveryoneWindowMs: 24 * 60 * 60_000,
  /** Reactions on offer: one per person per message. */
  reactions: ['👍', '❤️', '😂', '😮', '😢', '🙏'],
} as const;

export type MessageReactionEmoji = (typeof MESSAGING_RULES.reactions)[number];

export const MESSAGES_ERROR_CODES = {
  notFound: 'messages.not_found',
  notAllowed: 'messages.not_allowed',
  restricted: 'messages.restricted',
  rateLimited: 'messages.rate_limited',
  /** Not the sender's own message, removed or deleted, or the time to change it has passed. */
  notEditable: 'messages.not_editable',
} as const;
