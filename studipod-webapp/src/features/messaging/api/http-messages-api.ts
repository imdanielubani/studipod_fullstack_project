import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import {
  CANT_MESSAGE_REASONS,
  MESSAGE_STATUSES,
  type QuotedMessage,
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
  presence: '/messages/presence',
  conversation: (id: string) => `/messages/conversations/${encodeURIComponent(id)}`,
  messages: (id: string) => `/messages/conversations/${encodeURIComponent(id)}/messages`,
  read: (id: string) => `/messages/conversations/${encodeURIComponent(id)}/read`,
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

export const conversationSchema = z.object({
  id: z.string().min(1),
  partner: personSchema,
  lastMessage: z
    .object({
      id: z.string().min(1),
      text: z.string().nullable(),
      at: isoDate,
      fromMe: z.boolean(),
      status,
      isDeleted: z.boolean().default(false),
    })
    .nullable(),
  unreadCount: z.number().int().nonnegative(),
  isMarkedUnread: z.boolean(),
  isMuted: z.boolean(),
  isArchived: z.boolean(),
  isNewPartner: z.boolean(),
  canMessage: z.boolean(),
  cantMessageReason: z.enum(CANT_MESSAGE_REASONS).nullable(),
  updatedAt: isoDate,
}) satisfies z.ZodType<ConversationView>;

const quotedSchema = z.object({
  id: z.string().min(1),
  fromMe: z.boolean(),
  text: z.string().nullable(),
  isRemoved: z.boolean(),
  isDeleted: z.boolean(),
}) satisfies z.ZodType<QuotedMessage>;

// Fields added later default, so an older API still reads.
export const messageSchema = z.object({
  id: z.string().min(1),
  fromMe: z.boolean(),
  text: z.string().nullable(),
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
}) satisfies z.ZodType<MessageView>;

export const conversationsPageSchema = z.object({
  items: z.array(conversationSchema),
  unreadTotal: z.number().int().nonnegative(),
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

const presenceSettingsSchema = z.object({ showOnline: z.boolean() });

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
    conversation: (id) => call(MESSAGES_ENDPOINTS.conversation(id), conversationSchema),
    messages: (id, options) =>
      call(`${MESSAGES_ENDPOINTS.messages(id)}${messagesSearch(options)}`, messagesPageSchema),
    send: (id, text, options = {}) =>
      call(MESSAGES_ENDPOINTS.messages(id), messageSchema, {
        method: 'POST',
        body: options.replyToId ? { text, replyToId: options.replyToId } : { text },
      }),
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
    setPresenceSettings: (showOnline) =>
      call(MESSAGES_ENDPOINTS.presence, presenceSettingsSchema, {
        method: 'PATCH',
        body: { showOnline },
      }),
    report: async (report) => {
      await call(MESSAGES_ENDPOINTS.reports, null, { method: 'POST', body: report });
    },
  };
}
