/**
 * Messages API (studipod-backend `/v1/messages`): one-to-one conversations between connected
 * partners, their messages, read and delivery state, and reports from a conversation.
 * Every time is an ISO 8601 UTC string.
 */

export const CONVERSATION_LIST_FILTERS = ['all', 'unread', 'archived'] as const;
export type ConversationListFilter = (typeof CONVERSATION_LIST_FILTERS)[number];

export const MESSAGE_STATUSES = ['sent', 'delivered', 'seen'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

/**
 * Why a conversation can't take new messages. "unavailable" covers a block either way and an
 * account that isn't active, so a blocked person is never told they were blocked.
 */
export const CANT_MESSAGE_REASONS = ['notConnected', 'unavailable', 'restricted'] as const;
export type CantMessageReason = (typeof CANT_MESSAGE_REASONS)[number];

/** Reasons for reporting messages. */
export const MESSAGE_REPORT_REASONS = ['spam', 'harassment', 'offensive', 'other'] as const;
export type ApiMessageReportReason = (typeof MESSAGE_REPORT_REASONS)[number];

/** Reasons for reporting the person a conversation is with. */
export const PERSON_REPORT_REASONS = [
  'offensive',
  'harassment',
  'noShow',
  'fake',
  'spam',
  'other',
] as const;
export type ApiPersonReportReason = (typeof PERSON_REPORT_REASONS)[number];

export type MessagesPerson = {
  id: string;
  fullName: string;
  firstName: string;
  initials: string;
  avatarUrl: string | null;
  profession: string | null;
  city: string | null;
};

export type LastMessage = {
  id: string;
  /** Null when StudiPod removed the message. */
  text: string | null;
  at: string;
  fromMe: boolean;
  /** Only on your own messages. */
  status: MessageStatus | null;
};

export type ConversationView = {
  id: string;
  partner: MessagesPerson;
  lastMessage: LastMessage | null;
  unreadCount: number;
  isMarkedUnread: boolean;
  isMuted: boolean;
  isArchived: boolean;
  /** A connected partner nobody has written to yet. */
  isNewPartner: boolean;
  canMessage: boolean;
  cantMessageReason: CantMessageReason | null;
  /** The last message's time, else when you became partners. */
  updatedAt: string;
};

export type MessageView = {
  id: string;
  fromMe: boolean;
  /** Null when StudiPod removed it. */
  text: string | null;
  at: string;
  /** Only on your own messages. */
  status: MessageStatus | null;
  isRemoved: boolean;
};

/** You can read but not send until then (a moderation decision). */
export type MessagingRestriction = { until: string };

export type ConversationsPage = {
  items: ConversationView[];
  unreadTotal: number;
  restriction: MessagingRestriction | null;
};

export type MessagesPage = { items: MessageView[]; hasMore: boolean };

export type ConversationChange = {
  isMuted?: boolean;
  isArchived?: boolean;
  isMarkedUnread?: boolean;
};

export type MessagesReport =
  | {
      conversationId: string;
      messageIds: string[];
      reason: ApiMessageReportReason;
      details?: string;
      alsoBlock: boolean;
    }
  | {
      conversationId: string;
      messageIds?: never[];
      reason: ApiPersonReportReason;
      details?: string;
      alsoBlock: boolean;
    };

export interface MessagesApi {
  conversations(filter?: ConversationListFilter): Promise<ConversationsPage>;
  unread(): Promise<number>;
  /** Gets or starts the conversation with a connected partner. */
  start(partnerId: string): Promise<ConversationView>;
  conversation(id: string): Promise<ConversationView>;
  messages(id: string, options?: { before?: string; limit?: number }): Promise<MessagesPage>;
  send(id: string, text: string): Promise<MessageView>;
  read(id: string): Promise<void>;
  update(id: string, change: ConversationChange): Promise<ConversationView>;
  /** Hides a message for you only. */
  deleteForMe(id: string, messageId: string): Promise<void>;
  report(report: MessagesReport): Promise<void>;
}

export const MESSAGES_ERROR_CODES = {
  notFound: 'messages.not_found',
  notAllowed: 'messages.not_allowed',
  restricted: 'messages.restricted',
  rateLimited: 'messages.rate_limited',
  unavailable: 'messages.unavailable',
} as const;

/** The longest message (characters). */
export const MESSAGE_TEXT_MAX = 2000;
/** The most messages one report can point at. */
export const REPORT_MESSAGES_MAX = 20;
