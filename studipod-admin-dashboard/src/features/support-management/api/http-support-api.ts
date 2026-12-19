import type { HttpClient } from '@/services/http/http-client';

import {
  SUPPORT_ENDPOINTS as E,
  supportAgentsSchema,
  supportSummarySchema,
  ticketDetailSchema,
  ticketPageSchema,
  type SupportApi,
} from './contract';

/** SupportApi backed by the Studipod REST API. Every call carries the access token. */
export function createHttpSupportApi(http: HttpClient): SupportApi {
  const send = (path: string, method: 'POST' | 'PATCH', body: object) =>
    http.request(path, { method, authenticated: true, body, schema: ticketDetailSchema });

  return {
    listTickets: (query) =>
      http.request(E.list(query), { authenticated: true, schema: ticketPageSchema }),
    getTicket: (id) =>
      http.request(E.ticket(id), { authenticated: true, schema: ticketDetailSchema }),
    getScreenshot: (id, messageId) =>
      http.requestBlob(E.screenshot(id, messageId), { authenticated: true }),
    reply: (id, message, resolve) =>
      send(E.replies(id), 'POST', resolve ? { message, resolve: true } : { message }),
    addNote: (id, note) => send(E.notes(id), 'POST', { note }),
    assign: (id, administratorId) => send(E.assign(id), 'POST', { administratorId }),
    update: (id, changes) => send(E.ticket(id), 'PATCH', changes),
    listAgents: () => http.request(E.agents, { authenticated: true, schema: supportAgentsSchema }),
    getSummary: () =>
      http.request(E.summary, { authenticated: true, schema: supportSummarySchema }),
  };
}
