import type { z } from 'zod';

import type { HttpClient } from '@/services/http/http-client';

import {
  BOOKINGS_ENDPOINTS as E,
  disputePageSchema,
  disputeSchema,
  reliabilityPageSchema,
  sessionDetailSchema,
  sessionPageSchema,
  settingsResponseSchema,
  summarySchema,
  userSessionsSchema,
  type BookingsApi,
} from './contract';

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

/** BookingsApi backed by the StudiPod REST API. Every call carries the access token. */
export function createHttpBookingsApi(http: HttpClient): BookingsApi {
  const call = <T extends z.ZodType>(
    path: string,
    schema: T,
    method: Method = 'GET',
    body?: unknown,
  ) => http.request(path, { method, authenticated: true, body, schema });
  const send = async (path: string, method: Method, body?: unknown) => {
    await http.request(path, { method, authenticated: true, body });
  };

  return {
    getSummary: (query) => call(E.summary(query), summarySchema),
    listSessions: (query) => call(E.sessions(query), sessionPageSchema),
    getSession: (id) => call(E.session(id), sessionDetailSchema),
    cancelSession: (id, note) => call(E.cancel(id), sessionDetailSchema, 'POST', { note }),
    reverseNoShow: (id, userId, note) =>
      call(E.reverseNoShow(id, userId), sessionDetailSchema, 'POST', { note }),
    clearLateCancellation: (id, userId, note) =>
      call(E.clearLateCancellation(id, userId), sessionDetailSchema, 'POST', { note }),
    listDisputes: (query) => call(E.disputes(query), disputePageSchema),
    resolveDispute: (id, input) => call(E.resolveDispute(id), disputeSchema, 'POST', input),
    listReliability: (page) => call(E.reliability(page), reliabilityPageSchema),
    restrict: (input) => send(E.restrictions, 'POST', input),
    liftRestriction: (userId) => send(E.restriction(userId), 'DELETE'),
    getSettings: () => call(E.settings, settingsResponseSchema),
    saveSettings: (settings) => call(E.settings, settingsResponseSchema, 'PUT', { settings }),
    getUserSessions: (id) => call(E.userSessions(id), userSessionsSchema),
  };
}
