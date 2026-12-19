/**
 * Messages API (studipod-backend `/v1/messages`): one-to-one conversations between connected
 * partners, message requests from anyone else, study group chats, their messages and files,
 * read and delivery state, and reports from a conversation. Every time is an ISO 8601 UTC
 * string.
 */

/**
 * `requests`: message requests waiting for your answer (they show in no other list).
 * `groups`: study group chats that aren't archived.
 */
export const CONVERSATION_LIST_FILTERS = [
  'all',
  'unread',
  'groups',
  'archived',
  'requests',
] as const;
export type ConversationListFilter = (typeof CONVERSATION_LIST_FILTERS)[number];

export const MESSAGE_STATUSES = ['sent', 'delivered', 'seen'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

/**
 * Why a conversation can't take new messages. "unavailable" covers a block either way and an
 * account that isn't active, so a blocked person is never told they were blocked.
 */
export const CANT_MESSAGE_REASONS = [
  'notConnected',
  'unavailable',
  'restricted',
  'requestPending',
  /** StudiPod suspended the study group: its chat is read-only. */
  'groupSuspended',
] as const;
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

/** "Online", else "Last seen …"; null when either of you hides it or one blocked the other. */
export type Presence = { isOnline: boolean; lastSeenAt: string | null };

export type MessagesPerson = {
  id: string;
  fullName: string;
  firstName: string;
  initials: string;
  avatarUrl: string | null;
  profession: string | null;
  city: string | null;
  presence: Presence | null;
};

/** One-to-one conversations, or a study group's chat. */
export const CONVERSATION_KINDS = ['direct', 'group'] as const;
export type ConversationKind = (typeof CONVERSATION_KINDS)[number];

export const GROUP_MEMBER_ROLES = ['owner', 'moderator', 'member'] as const;
export type GroupMemberRole = (typeof GROUP_MEMBER_ROLES)[number];

/** A study group's chat: the group as the list shows it. */
export type ConversationGroup = {
  id: string;
  name: string;
  initials: string;
  memberCount: number;
  /** The candidate's role. */
  myRole: GroupMemberRole;
  /** Suspended by StudiPod: read-only until restored. */
  status: 'active' | 'suspended';
};

/** Who wrote a message in a group chat, with their role now (null once they left). */
export type MessageSender = {
  id: string;
  fullName: string;
  firstName: string;
  initials: string;
  avatarUrl: string | null;
  role: GroupMemberRole | null;
};

/** "Who can message you": who may send you a message request. */
export const MESSAGE_POLICIES = ['everyone', 'partnersGroups', 'partners'] as const;
export type MessagePolicy = (typeof MESSAGE_POLICIES)[number];

/**
 * Settings › Privacy kept by the Messages API. `readReceipts`: "Seen" shows only when both
 * people have read receipts on.
 */
export type MessagingSettings = {
  showOnline: boolean;
  readReceipts: boolean;
  whoCanMessage: MessagePolicy;
};

export const ATTACHMENT_KINDS = ['image', 'pdf'] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

/** What a quote or a list preview says about a file. */
export type FileSummary = { kind: AttachmentKind; name: string };

/**
 * A message's file. `url` is a short-lived signed link that shows it, `downloadUrl` one that
 * saves it under its name (both null when files are off); load the message again for new
 * ones after `urlExpiresAt`.
 */
export type Attachment = FileSummary & {
  contentType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  url: string | null;
  downloadUrl: string | null;
  urlExpiresAt: string | null;
};

/** Photos (JPG, PNG, WebP) and PDFs, one per message, up to 50 MB. */
export const ATTACHMENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;
export const ATTACHMENT_MAX_BYTES = 50 * 1024 * 1024;

export type LastMessage = {
  id: string;
  /** Null when StudiPod removed the message or the sender deleted it for everyone. */
  text: string | null;
  at: string;
  fromMe: boolean;
  /** Only on your own messages. */
  status: MessageStatus | null;
  /** Deleted for everyone by the sender. */
  isDeleted: boolean;
  /** Its file (the text is empty when sent without a caption). */
  attachment: FileSummary | null;
  /** Who sent it, in a group chat; null (or missing from older APIs) one-to-one. */
  sender?: MessageSender | null;
  /** Group chats: you blocked its sender (missing from older APIs means no). */
  senderBlockedByYou?: boolean;
  /** It carries a Feed post or reel ("Shared a post" when its text is empty). */
  isSharedPost?: boolean;
  /** It carries someone's profile ("Shared a profile" when its text is empty). */
  isSharedProfile?: boolean;
  /**
   * It replies to a study partner's story: "Replied to your story: …" for the story's owner,
   * "You replied to their story" for you (missing from older APIs means no).
   */
  isStoryReply?: boolean;
};

/** A message request waiting for an answer; `fromMe` when you sent it. */
export type MessageRequest = { fromMe: boolean };

export type ConversationView = {
  id: string;
  kind: ConversationKind;
  /** The other person; null for a group chat. */
  partner: MessagesPerson | null;
  /** The study group; null one-to-one. */
  group: ConversationGroup | null;
  lastMessage: LastMessage | null;
  unreadCount: number;
  isMarkedUnread: boolean;
  isMuted: boolean;
  isArchived: boolean;
  /** A connected partner nobody has written to yet. */
  isNewPartner: boolean;
  canMessage: boolean;
  cantMessageReason: CantMessageReason | null;
  /** Null for partners and accepted requests. */
  request: MessageRequest | null;
  /** The last message's time, else when you became partners. */
  updatedAt: string;
};

/** Reactions on offer: one per person per message. */
export const MESSAGE_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const;
export type MessageReaction = (typeof MESSAGE_REACTIONS)[number];

/** The sender can edit a message for 15 minutes after sending it. */
export const MESSAGE_EDIT_WINDOW_MS = 15 * 60_000;
/** The sender can delete a message for everyone for 24 hours after sending it. */
export const MESSAGE_DELETE_WINDOW_MS = 24 * 60 * 60_000;

/** The message a reply quotes; its text is null when removed or deleted for everyone. */
export type QuotedMessage = {
  id: string;
  fromMe: boolean;
  /** Who wrote it, in a group chat. */
  sender?: MessageSender | null;
  text: string | null;
  attachment: FileSummary | null;
  isRemoved: boolean;
  isDeleted: boolean;
};

/** One emoji on a message: how many chose it, and whether you did. */
export type ReactionCount = { emoji: string; count: number; isMine: boolean };

/**
 * A Feed post or reel sent to a chat, as you may see it. Not available when it was deleted,
 * removed or hidden, or isn't shared with you: the other fields are then empty.
 */
export type SharedPostView = {
  id: string;
  isAvailable: boolean;
  kind: 'post' | 'reel' | null;
  author: { id: string; fullName: string; initials: string; avatarUrl: string | null } | null;
  /** The caption, cut to 200 characters. */
  text: string | null;
  /** The first photo or a video's cover still; signed and short-lived. */
  imageUrl: string | null;
  isVideo: boolean;
  /** Photos and videos in a post (0 for reels). */
  mediaCount: number;
};

/**
 * Someone's profile sent to a chat, as you may see it. Not available when the account is
 * closed or either of you blocked the other: the other fields are then empty.
 */
export type SharedProfileView = {
  id: string;
  isAvailable: boolean;
  fullName: string | null;
  initials: string | null;
  avatarUrl: string | null;
  /** Their main exam ("Final FRCA"); empty without one. */
  exam: string;
  /** Your study partner. */
  isPartner: boolean;
  /** Your own profile. */
  isMe: boolean;
};

/**
 * The study partner's story a message replies to, as you may see it. Not available once it
 * ran out (24 hours), was deleted or removed, or you may no longer see it: the other fields
 * are then null and the reply's words stay.
 */
export type StoryReplyView = {
  id: string;
  isAvailable: boolean;
  kind: 'photo' | 'video' | null;
  /** The photo or the video's cover still; signed and short-lived. */
  imageUrl: string | null;
  /** Whose story it is (to open it in the story viewer). */
  ownerId: string | null;
  expiresAt: string | null;
};

/** A reply to a partner's story: the message and the one-to-one chat it went to. */
export type StoryReplyResult = { conversationId: string; message: MessageView };

/**
 * Sample and mock only: which chat a sample story's reply goes to, and its preview (the
 * sample's stories aren't known to the mock Messages). The API ignores it.
 */
export type SampleStoryReply = { partnerId: string; preview: StoryReplyView };

/** Someone named "@Full Name" in a study group message; `isMe` when it's you. */
export type MessageMention = { userId: string; name: string; isMe: boolean };

export type MessageView = {
  id: string;
  fromMe: boolean;
  /** Who sent it, in a group chat ("Chidi Okafor · Moderator"); null one-to-one. */
  sender?: MessageSender | null;
  /** Null when StudiPod removed it or the sender deleted it for everyone; empty for a file without a caption. */
  text: string | null;
  /** Its file; null when removed or deleted. */
  attachment: Attachment | null;
  /** A Feed post or reel sent with it (its text is the optional note). */
  sharedPost?: SharedPostView | null;
  /** Someone's profile sent with it (its text is the optional note). */
  sharedProfile?: SharedProfileView | null;
  /** The study partner's story it replies to (its text is the reply). */
  story?: StoryReplyView | null;
  at: string;
  /** Only on your own messages. Always "sent" in group chats (no delivered or seen). */
  status: MessageStatus | null;
  /** Removed by StudiPod. */
  isRemoved: boolean;
  /** Deleted for everyone by the sender. */
  isDeleted: boolean;
  /** When the sender last edited it; null if never. */
  editedAt: string | null;
  replyTo: QuotedMessage | null;
  reactions: ReactionCount[];
  /**
   * Group chats: people mentioned as "@Full Name" (empty one-to-one, when removed or deleted,
   * and from older APIs).
   */
  mentions?: MessageMention[];
  /**
   * Group chats: you blocked its sender, so it shows collapsed until you choose Show
   * (missing from older APIs means no).
   */
  senderBlockedByYou?: boolean;
};

/** You can read but not send until then (a moderation decision). */
export type MessagingRestriction = { until: string };

export type ConversationsPage = {
  items: ConversationView[];
  unreadTotal: number;
  /** Message requests waiting for your answer. */
  requestsCount: number;
  restriction: MessagingRestriction | null;
};

export type MessagesPage = { items: MessageView[]; hasMore: boolean };

/** A message found by search, newest first. */
export type SearchMatch = { conversationId: string; message: MessageView };
export type SearchPage = { items: SearchMatch[]; hasMore: boolean };

/** Search takes 2 to 100 characters. */
export const SEARCH_MIN = 2;
export const SEARCH_MAX = 100;

export type ConversationChange = {
  isMuted?: boolean;
  isArchived?: boolean;
  isMarkedUnread?: boolean;
};

/** In a group chat `messageIds` is required, all from one member: that member is reported. */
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
  /** Gets or starts the conversation with a partner, or a message request with anyone else. */
  start(partnerId: string): Promise<ConversationView>;
  /** Both of you can write from now on. */
  accept(id: string): Promise<ConversationView>;
  /** The request is gone for you; its sender isn't told. */
  decline(id: string, options?: { alsoBlock?: boolean }): Promise<void>;
  conversation(id: string): Promise<ConversationView>;
  messages(id: string, options?: { before?: string; limit?: number }): Promise<MessagesPage>;
  /**
   * `replyToId`: quotes an earlier message of this conversation. `mentions`: group chats, the
   * ids of members written as "@Full Name" in the text (at most 10; ignored one-to-one).
   * `sharedPostId`: sends a Feed post or reel; `sharedProfileId`: sends someone's profile (not
   * both). The text is then an optional note ('' for none).
   */
  send(
    id: string,
    text: string,
    options?: {
      replyToId?: string;
      mentions?: readonly string[];
      sharedPostId?: string;
      sharedProfileId?: string;
    },
  ): Promise<MessageView>;
  /**
   * Replies to a study partner's live story: a message in your one-to-one chat with them
   * (started if needed) carrying a preview of the story. `sample`: sample and mock only.
   */
  replyToStory(storyId: string, text: string, sample?: SampleStoryReply): Promise<StoryReplyResult>;
  /** One photo or PDF with an optional caption (`text`). */
  sendFile(
    id: string,
    file: File,
    options?: { text?: string; replyToId?: string },
  ): Promise<MessageView>;
  /** Your own message, for 15 minutes after sending. */
  edit(id: string, messageId: string, text: string): Promise<MessageView>;
  /** Your own message, for 24 hours after sending; both of you see it was deleted. */
  deleteForEveryone(id: string, messageId: string): Promise<void>;
  /** Sets your one reaction on a message (it replaces your earlier one). */
  react(id: string, messageId: string, emoji: MessageReaction): Promise<MessageView>;
  unreact(id: string, messageId: string): Promise<void>;
  read(id: string): Promise<void>;
  update(id: string, change: ConversationChange): Promise<ConversationView>;
  /** Hides a message for you only, straight away. */
  deleteForMe(id: string, messageId: string): Promise<void>;
  /** Undo of deleteForMe: the message shows for you again. */
  restore(id: string, messageId: string): Promise<void>;
  /** Every conversation's messages, newest match first; `before` pages further back. */
  search(query: string, options?: { before?: string }): Promise<SearchPage>;
  /** Whether people see when you're online (off also hides theirs from you), and who can message you. */
  presenceSettings(): Promise<MessagingSettings>;
  setPresenceSettings(change: Partial<MessagingSettings>): Promise<MessagingSettings>;
  report(report: MessagesReport): Promise<void>;
}

export const MESSAGES_ERROR_CODES = {
  notFound: 'messages.not_found',
  notAllowed: 'messages.not_allowed',
  restricted: 'messages.restricted',
  rateLimited: 'messages.rate_limited',
  unavailable: 'messages.unavailable',
  /** Not your message, removed or deleted, or the time to change it has passed. */
  notEditable: 'messages.not_editable',
  /** 10 message requests in 24 hours; `meta.retryAt`. */
  requestLimited: 'messages.request_limited',
  noRequest: 'messages.no_request',
  fileTooLarge: 'messages.file_too_large',
  fileUnsupported: 'messages.file_unsupported',
  /** A message request's one message can't be a file. */
  fileNotAllowed: 'messages.file_not_allowed',
  filesUnavailable: 'messages.files_unavailable',
} as const;

/** The longest message (characters). */
export const MESSAGE_TEXT_MAX = 2000;
/** The most people one message can mention. */
export const MESSAGE_MENTIONS_MAX = 10;
/** The most messages one report can point at. */
export const REPORT_MESSAGES_MAX = 20;
