import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import {
  ATTACHMENT_KINDS,
  CANT_MESSAGE_REASONS,
  CONVERSATION_KINDS,
  GROUP_MEMBER_ROLES,
  MESSAGE_POLICIES,
  MESSAGE_STATUSES,
  type Attachment,
  type FileSummary,
  type MessageSender,
  type QuotedMessage,
  type SharedPostView,
  type SharedProfileView,
  type StoryReplyResult,
  type StoryReplyView,
  type ConversationListFilter,
  type ConversationsPage,
  type ConversationView,
  type MessagesApi,
  type MessagesPage,
  type MessageView,
  type SearchPage,
} from './contract';

/** Messages routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const MESSAGES_ENDPOINTS = {
  conversations: '/messages/conversations',
  unread: '/messages/unread',
  reports: '/messages/reports',
  search: '/messages/search',
  storyReplies: '/messages/story-replies',
  presence: '/messages/presence',
  conversation: (id: string) => `/messages/conversations/${encodeURIComponent(id)}`,
  messages: (id: string) => `/messages/conversations/${encodeURIComponent(id)}/messages`,
  read: (id: string) => `/messages/conversations/${encodeURIComponent(id)}/read`,
  file: (id: string) => `/messages/conversations/${encodeURIComponent(id)}/messages/file`,
  accept: (id: string) => `/messages/conversations/${encodeURIComponent(id)}/accept`,
  decline: (id: string) => `/messages/conversations/${encodeURIComponent(id)}/decline`,
  message: (id: string, messageId: string) =>
    `/messages/conversations/${encodeURIComponent(id)}/messages/${encodeURIComponent(messageId)}`,
  restore: (id: string, messageId: string) =>
    `/messages/conversations/${encodeURIComponent(id)}/messages/${encodeURIComponent(messageId)}/restore`,
  everyone: (id: string, messageId: string) =>
    `/messages/conversations/${encodeURIComponent(id)}/messages/${encodeURIComponent(messageId)}/everyone`,
  reaction: (id: string, messageId: string) =>
    `/messages/conversations/${encodeURIComponent(id)}/messages/${encodeURIComponent(messageId)}/reaction`,
} as const;

const isoDate = z.iso.datetime({ offset: true });
const status = z.enum(MESSAGE_STATUSES).nullable();

const fileSummarySchema = z.object({
  kind: z.enum(ATTACHMENT_KINDS),
  name: z.string(),
}) satisfies z.ZodType<FileSummary>;

const attachmentSchema = fileSummarySchema.extend({
  contentType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  url: z.string().nullable(),
  // Older APIs have no download link: Download falls back to `url`.
  downloadUrl: z.string().nullable().default(null),
  urlExpiresAt: isoDate.nullable(),
}) satisfies z.ZodType<Attachment>;

const personSchema = z.object({
  id: z.string().min(1),
  fullName: z.string(),
  firstName: z.string(),
  initials: z.string(),
  avatarUrl: z.string().nullable(),
  profession: z.string().nullable(),
  city: z.string().nullable(),
  presence: z.object({ isOnline: z.boolean(), lastSeenAt: isoDate.nullable() }).nullable(),
});

/** Who wrote a group message; one-to-one conversations (and older APIs) send none. */
const senderSchema = z
  .object({
    id: z.string().min(1),
    fullName: z.string(),
    firstName: z.string(),
    initials: z.string(),
    avatarUrl: z.string().nullable(),
    role: z.enum(GROUP_MEMBER_ROLES).nullable(),
  })
  .nullable()
  .default(null) satisfies z.ZodType<MessageSender | null>;

const groupSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  initials: z.string(),
  memberCount: z.number().int().nonnegative(),
  myRole: z.enum(GROUP_MEMBER_ROLES),
  status: z.enum(['active', 'suspended']),
});

// `kind` and `group` came with study groups: an older API's conversations are one-to-one.
export const conversationSchema = z
  .object({
    id: z.string().min(1),
    kind: z.enum(CONVERSATION_KINDS).default('direct'),
    partner: personSchema.nullable(),
    group: groupSchema.nullable().default(null),
    lastMessage: z
      .object({
        id: z.string().min(1),
        text: z.string().nullable(),
        at: isoDate,
        fromMe: z.boolean(),
        status,
        isDeleted: z.boolean().default(false),
        attachment: fileSummarySchema.nullable().default(null),
        sender: senderSchema,
        senderBlockedByYou: z.boolean().default(false),
        isSharedPost: z.boolean().default(false),
        isSharedProfile: z.boolean().default(false),
        isStoryReply: z.boolean().default(false),
      })
      .nullable(),
    unreadCount: z.number().int().nonnegative(),
    isMarkedUnread: z.boolean(),
    isMuted: z.boolean(),
    isArchived: z.boolean(),
    isNewPartner: z.boolean(),
    canMessage: z.boolean(),
    cantMessageReason: z.enum(CANT_MESSAGE_REASONS).nullable(),
    request: z.object({ fromMe: z.boolean() }).nullable().default(null),
    updatedAt: isoDate,
  })
  // A one-to-one conversation always names the other person; a group chat its group.
  .refine((view) => (view.kind === 'group' ? view.group !== null : view.partner !== null), {
    message: 'A conversation names its partner or its group.',
  }) satisfies z.ZodType<ConversationView>;

const quotedSchema = z.object({
  id: z.string().min(1),
  fromMe: z.boolean(),
  sender: senderSchema,
  text: z.string().nullable(),
  attachment: fileSummarySchema.nullable().default(null),
  isRemoved: z.boolean(),
  isDeleted: z.boolean(),
}) satisfies z.ZodType<QuotedMessage>;

export const sharedPostSchema = z.object({
  id: z.string().min(1),
  isAvailable: z.boolean(),
  kind: z.enum(['post', 'reel']).nullable(),
  author: z
    .object({
      id: z.string().min(1),
      fullName: z.string(),
      initials: z.string(),
      avatarUrl: z.string().nullable(),
    })
    .nullable(),
  text: z.string().nullable(),
  imageUrl: z.string().nullable(),
  isVideo: z.boolean(),
  mediaCount: z.number().int().nonnegative(),
}) satisfies z.ZodType<SharedPostView>;

export const sharedProfileSchema = z.object({
  id: z.string().min(1),
  isAvailable: z.boolean(),
  fullName: z.string().nullable().default(null),
  initials: z.string().nullable().default(null),
  avatarUrl: z.string().nullable().default(null),
  exam: z.string().default(''),
  isPartner: z.boolean().default(false),
  isMe: z.boolean().default(false),
}) satisfies z.ZodType<SharedProfileView>;

export const storyReplySchema = z.object({
  id: z.string().min(1),
  isAvailable: z.boolean(),
  kind: z.enum(['photo', 'video']).nullable().default(null),
  imageUrl: z.string().nullable().default(null),
  ownerId: z.string().nullable().default(null),
  expiresAt: isoDate.nullable().default(null),
}) satisfies z.ZodType<StoryReplyView>;

// Fields added later default, so an older API still reads.
export const messageSchema = z.object({
  id: z.string().min(1),
  fromMe: z.boolean(),
  sender: senderSchema,
  text: z.string().nullable(),
  attachment: attachmentSchema.nullable().default(null),
  sharedPost: sharedPostSchema.nullable().default(null),
  sharedProfile: sharedProfileSchema.nullable().default(null),
  story: storyReplySchema.nullable().default(null),
  at: isoDate,
  status,
  isRemoved: z.boolean(),
  isDeleted: z.boolean().default(false),
  editedAt: isoDate.nullable().default(null),
  replyTo: quotedSchema.nullable().default(null),
  reactions: z
    .array(
      z.object({
        emoji: z.string().min(1),
        count: z.number().int().positive(),
        isMine: z.boolean(),
      }),
    )
    .default([]),
  mentions: z
    .array(z.object({ userId: z.string().min(1), name: z.string(), isMe: z.boolean() }))
    .default([]),
  senderBlockedByYou: z.boolean().default(false),
}) satisfies z.ZodType<MessageView>;

export const conversationsPageSchema = z.object({
  items: z.array(conversationSchema),
  unreadTotal: z.number().int().nonnegative(),
  requestsCount: z.number().int().nonnegative().default(0),
  restriction: z.object({ until: isoDate }).nullable(),
}) satisfies z.ZodType<ConversationsPage>;

export const messagesPageSchema = z.object({
  items: z.array(messageSchema),
  hasMore: z.boolean(),
}) satisfies z.ZodType<MessagesPage>;

export const searchPageSchema = z.object({
  items: z.array(z.object({ conversationId: z.string().min(1), message: messageSchema })),
  hasMore: z.boolean(),
}) satisfies z.ZodType<SearchPage>;

const presenceSettingsSchema = z.object({
  showOnline: z.boolean(),
  readReceipts: z.boolean().default(true),
  whoCanMessage: z.enum(MESSAGE_POLICIES).default('everyone'),
});

const unreadSchema = z.object({ count: z.number().int().nonnegative() });

/** `?before=…&limit=…` for an older page of messages. */
export function messagesSearch(options: { before?: string; limit?: number } = {}): string {
  const params = new URLSearchParams();
  if (options.before) params.set('before', options.before);
  if (options.limit) params.set('limit', String(options.limit));
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function createHttpMessagesApi(baseUrl: string): MessagesApi {
  const call = <T>(
    path: string,
    schema: z.ZodType<T> | null,
    init: { method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'; body?: unknown } = {},
  ) =>
    withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, path, { ...init, schema, accessToken }),
    );

  return {
    conversations: (filter: ConversationListFilter = 'all') =>
      call(`${MESSAGES_ENDPOINTS.conversations}?filter=${filter}`, conversationsPageSchema),
    unread: async () => (await call(MESSAGES_ENDPOINTS.unread, unreadSchema)).count,
    start: (partnerId) =>
      call(MESSAGES_ENDPOINTS.conversations, conversationSchema, {
        method: 'POST',
        body: { partnerId },
      }),
    accept: (id) => call(MESSAGES_ENDPOINTS.accept(id), conversationSchema, { method: 'POST' }),
    decline: async (id, options = {}) => {
      await call(MESSAGES_ENDPOINTS.decline(id), null, {
        method: 'POST',
        body: { alsoBlock: options.alsoBlock ?? false },
      });
    },
    conversation: (id) => call(MESSAGES_ENDPOINTS.conversation(id), conversationSchema),
    messages: (id, options) =>
      call(`${MESSAGES_ENDPOINTS.messages(id)}${messagesSearch(options)}`, messagesPageSchema),
    send: (id, text, options = {}) =>
      call(MESSAGES_ENDPOINTS.messages(id), messageSchema, {
        method: 'POST',
        body: {
          text,
          ...(options.replyToId ? { replyToId: options.replyToId } : {}),
          ...(options.mentions?.length ? { mentions: [...options.mentions] } : {}),
          ...(options.sharedPostId ? { sharedPostId: options.sharedPostId } : {}),
          ...(options.sharedProfileId ? { sharedProfileId: options.sharedProfileId } : {}),
        },
      }),
    replyToStory: (storyId, text) =>
      call(
        MESSAGES_ENDPOINTS.storyReplies,
        z.object({
          conversationId: z.string().min(1),
          message: messageSchema,
        }) satisfies z.ZodType<StoryReplyResult>,
        { method: 'POST', body: { storyId, text } },
      ),
    sendFile: (id, file, options = {}) => {
      const form = new FormData();
      if (options.text) form.append('text', options.text);
      if (options.replyToId) form.append('replyToId', options.replyToId);
      form.append('file', file, file.name);
      return call(MESSAGES_ENDPOINTS.file(id), messageSchema, { method: 'POST', body: form });
    },
    edit: (id, messageId, text) =>
      call(MESSAGES_ENDPOINTS.message(id, messageId), messageSchema, {
        method: 'PATCH',
        body: { text },
      }),
    deleteForEveryone: async (id, messageId) => {
      await call(MESSAGES_ENDPOINTS.everyone(id, messageId), null, { method: 'DELETE' });
    },
    react: (id, messageId, emoji) =>
      call(MESSAGES_ENDPOINTS.reaction(id, messageId), messageSchema, {
        method: 'PUT',
        body: { emoji },
      }),
    unreact: async (id, messageId) => {
      await call(MESSAGES_ENDPOINTS.reaction(id, messageId), null, { method: 'DELETE' });
    },
    read: async (id) => {
      await call(MESSAGES_ENDPOINTS.read(id), null, { method: 'POST' });
    },
    update: (id, change) =>
      call(MESSAGES_ENDPOINTS.conversation(id), conversationSchema, {
        method: 'PATCH',
        body: change,
      }),
    deleteForMe: async (id, messageId) => {
      await call(MESSAGES_ENDPOINTS.message(id, messageId), null, { method: 'DELETE' });
    },
    restore: async (id, messageId) => {
      await call(MESSAGES_ENDPOINTS.restore(id, messageId), null, { method: 'POST' });
    },
    search: (query, options = {}) => {
      const params = new URLSearchParams({ q: query });
      if (options.before) params.set('before', options.before);
      return call(`${MESSAGES_ENDPOINTS.search}?${params.toString()}`, searchPageSchema);
    },
    presenceSettings: () => call(MESSAGES_ENDPOINTS.presence, presenceSettingsSchema),
    setPresenceSettings: (change) =>
      call(MESSAGES_ENDPOINTS.presence, presenceSettingsSchema, {
        method: 'PATCH',
        body: change,
      }),
    report: async (report) => {
      await call(MESSAGES_ENDPOINTS.reports, null, { method: 'POST', body: report });
    },
  };
}
