import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import { SUPPORT_TOPICS } from '../lib/sample-settings';
import type { SupportApi, SupportContact, SupportTicket } from './contract';

/** Support routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const SUPPORT_ENDPOINTS = {
  contact: '/support/contact',
  tickets: '/support/tickets',
  screenshot: (ticketId: string) => `/support/tickets/${encodeURIComponent(ticketId)}/screenshot`,
} as const;

/** Screenshots can be slow on mobile networks. */
const SCREENSHOT_TIMEOUT_MS = 60_000;

export const ticketSchema: z.ZodType<SupportTicket> = z.object({
  id: z.string().min(1),
  number: z.number().int().positive(),
  topic: z.enum(SUPPORT_TOPICS),
  subject: z.string(),
  status: z.enum(['open', 'awaiting-candidate', 'resolved', 'closed']),
  hasScreenshot: z.boolean(),
  createdAt: z.iso.datetime({ offset: true }),
});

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
  };
}
