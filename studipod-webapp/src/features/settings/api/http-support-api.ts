import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiBlobRequest, apiRequest } from '@/lib/api/http-client';

import { SUPPORT_TOPICS } from '../lib/sample-settings';
import type {
  SupportApi,
  SupportContact,
  SupportThreadMessage,
  SupportTicket,
  SupportTicketDetail,
} from './contract';

/** Support routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const SUPPORT_ENDPOINTS = {
  contact: '/support/contact',
  tickets: '/support/tickets',
  summary: '/support/tickets/summary',
  ticket: (ticketId: string) => `/support/tickets/${encodeURIComponent(ticketId)}`,
  screenshot: (ticketId: string) => `/support/tickets/${encodeURIComponent(ticketId)}/screenshot`,
  replies: (ticketId: string) => `/support/tickets/${encodeURIComponent(ticketId)}/replies`,
  close: (ticketId: string) => `/support/tickets/${encodeURIComponent(ticketId)}/close`,
  messageScreenshot: (ticketId: string, messageId: string) =>
    `/support/tickets/${encodeURIComponent(ticketId)}/messages/${encodeURIComponent(messageId)}/screenshot`,
} as const;

/** Screenshots can be slow on mobile networks. */
const SCREENSHOT_TIMEOUT_MS = 60_000;

const ISO = z.iso.datetime({ offset: true });

const ticketFields = {
  id: z.string().min(1),
  number: z.number().int().positive(),
  topic: z.enum(SUPPORT_TOPICS),
  subject: z.string(),
  status: z.enum(['open', 'awaiting-candidate', 'resolved', 'closed']),
  hasScreenshot: z.boolean(),
  createdAt: ISO,
  unread: z.boolean(),
  lastActivityAt: ISO,
};

export const ticketSchema: z.ZodType<SupportTicket> = z.object(ticketFields);

const threadMessageSchema: z.ZodType<SupportThreadMessage> = z.object({
  id: z.string().min(1),
  from: z.enum(['candidate', 'support']),
  authorName: z.string(),
  body: z.string(),
  hasScreenshot: z.boolean(),
  createdAt: ISO,
});

export const ticketDetailSchema: z.ZodType<SupportTicketDetail> = z.object({
  ...ticketFields,
  relatedSession: z.string().nullable(),
  canReply: z.boolean(),
  canClose: z.boolean(),
  reopenUntil: ISO.nullable(),
  thread: z.array(threadMessageSchema),
});

const summarySchema = z.object({ unread: z.number().int().nonnegative() });

export const contactSchema: z.ZodType<SupportContact> = z.object({
  supportEmail: z.string(),
  phoneLabel: z.string(),
  phone: z.string(),
});

export function createHttpSupportApi(baseUrl: string): SupportApi {
  return {
    contactDetails: () =>
      withAccessToken(baseUrl, (accessToken) =>
        apiRequest(baseUrl, SUPPORT_ENDPOINTS.contact, { schema: contactSchema, accessToken }),
      ),

    createTicket: (input) =>
      withAccessToken(baseUrl, (accessToken) =>
        apiRequest(baseUrl, SUPPORT_ENDPOINTS.tickets, {
          method: 'POST',
          schema: ticketSchema,
          body: input,
          accessToken,
        }),
      ),

    listTickets: () =>
      withAccessToken(baseUrl, (accessToken) =>
        apiRequest(baseUrl, SUPPORT_ENDPOINTS.tickets, {
          schema: z.array(ticketSchema),
          accessToken,
        }),
      ),

    attachScreenshot: (ticketId, file) =>
      withAccessToken(baseUrl, (accessToken) => {
        // A fresh form per attempt: a retried request can't reuse a sent body.
        const form = new FormData();
        form.append('screenshot', file);
        return apiRequest(baseUrl, SUPPORT_ENDPOINTS.screenshot(ticketId), {
          method: 'PUT',
          schema: ticketSchema,
          body: form,
          accessToken,
          timeoutMs: SCREENSHOT_TIMEOUT_MS,
        });
      }),

    summary: () =>
      withAccessToken(baseUrl, (accessToken) =>
        apiRequest(baseUrl, SUPPORT_ENDPOINTS.summary, { schema: summarySchema, accessToken }),
      ),

    getTicket: (ticketId) =>
      withAccessToken(baseUrl, (accessToken) =>
        apiRequest(baseUrl, SUPPORT_ENDPOINTS.ticket(ticketId), {
          schema: ticketDetailSchema,
          accessToken,
        }),
      ),

    reply: (ticketId, message) =>
      withAccessToken(baseUrl, (accessToken) =>
        apiRequest(baseUrl, SUPPORT_ENDPOINTS.replies(ticketId), {
          method: 'POST',
          schema: ticketDetailSchema,
          body: { message },
          accessToken,
        }),
      ),

    attachReplyScreenshot: (ticketId, messageId, file) =>
      withAccessToken(baseUrl, (accessToken) => {
        const form = new FormData();
        form.append('screenshot', file);
        return apiRequest(baseUrl, SUPPORT_ENDPOINTS.messageScreenshot(ticketId, messageId), {
          method: 'PUT',
          schema: ticketDetailSchema,
          body: form,
          accessToken,
          timeoutMs: SCREENSHOT_TIMEOUT_MS,
        });
      }),

    closeTicket: (ticketId) =>
      withAccessToken(baseUrl, (accessToken) =>
        apiRequest(baseUrl, SUPPORT_ENDPOINTS.close(ticketId), {
          method: 'POST',
          schema: ticketDetailSchema,
          accessToken,
        }),
      ),

    screenshot: (ticketId, messageId) =>
      withAccessToken(baseUrl, (accessToken) =>
        apiBlobRequest(baseUrl, SUPPORT_ENDPOINTS.messageScreenshot(ticketId, messageId), {
          accessToken,
          timeoutMs: SCREENSHOT_TIMEOUT_MS,
        }),
      ),
  };
}
