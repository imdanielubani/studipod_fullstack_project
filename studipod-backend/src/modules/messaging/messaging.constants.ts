// Webapp Messages: one-to-one conversations between partners, message requests, and the
// chats of study groups.

/**
 * `requests`: message requests others sent you (they never show in the other lists).
 * `groups`: study group chats that aren't archived.
 */
export const CONVERSATION_FILTERS = ['all', 'unread', 'groups', 'archived', 'requests'] as const;
export type ConversationFilter = (typeof CONVERSATION_FILTERS)[number];

export const DELIVERY_STATUSES = ['sent', 'delivered', 'seen'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

/**
 * `requestPending`: a message request is waiting for an answer. The person who sent it can't
 * write again until it is accepted; the person who received it answers first.
 * `groupSuspended`: StudiPod suspended the study group; its chat is read-only.
 */
export const CANT_MESSAGE_REASONS = [
  'notConnected',
  'unavailable',
  'restricted',
  'requestPending',
  'groupSuspended',
] as const;

/** One-to-one conversations, or the chat of a study group. */
export const CONVERSATION_KINDS = ['direct', 'group'] as const;
export type ConversationKind = (typeof CONVERSATION_KINDS)[number];
export type CantMessageReason = (typeof CANT_MESSAGE_REASONS)[number];

/**
 * Settings › Privacy › Who can message you. `partnersGroups` also admits people who share an
 * active study group with you.
 */
export const MESSAGE_POLICIES = ['everyone', 'partnersGroups', 'partners'] as const;
export type MessagePolicyValue = (typeof MESSAGE_POLICIES)[number];

export const ATTACHMENT_KINDS = ['image', 'pdf'] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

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
  /** New message requests one person may send in any 24 hours. */
  requestsPerDay: 10,
  dayMs: 24 * 60 * 60_000,
  attachments: {
    /** One file per message, up to 50 MB. */
    maxBytes: 50 * 1024 * 1024,
    /** Image formats accepted, read from the contents (never the name or type). */
    imageFormats: ['jpeg', 'png', 'webp'],
    /** Refuses decompression bombs before decoding (a 40 MP photo still fits). */
    maxInputPixels: 40_000_000,
    /** Images are re-saved to fit inside this many pixels a side, without metadata. */
    maxImageSide: 2560,
    imageQuality: 85,
    fileNameMax: 120,
  },
} as const;

export type MessageReactionEmoji = (typeof MESSAGING_RULES.reactions)[number];

export const MESSAGES_ERROR_CODES = {
  notFound: 'messages.not_found',
  notAllowed: 'messages.not_allowed',
  restricted: 'messages.restricted',
  rateLimited: 'messages.rate_limited',
  /** Not the sender's own message, removed or deleted, or the time to change it has passed. */
  notEditable: 'messages.not_editable',
  /** 10 message requests sent in the last 24 hours. */
  requestLimited: 'messages.request_limited',
  /** Accept or delete: there's no message request waiting for this person. */
  noRequest: 'messages.no_request',
  fileTooLarge: 'messages.file_too_large',
  /** Not a JPG, PNG or WebP image or a PDF (checked from the contents). */
  fileUnsupported: 'messages.file_unsupported',
  /** Files can't be sent in a message request. */
  fileNotAllowed: 'messages.file_not_allowed',
  /** File storage isn't set up on this server. */
  filesUnavailable: 'messages.files_unavailable',
} as const;
