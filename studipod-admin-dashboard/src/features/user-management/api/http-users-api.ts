import { z } from 'zod';

import type { HttpClient } from '@/services/http/http-client';

import {
  USERS_ENDPOINTS as E,
  actionResultSchema,
  challengeSchema,
  codeResentSchema,
  deactivationRequestSchema,
  planChangeSchema,
  userFilterOptionsSchema,
  userListSchema,
  userProfileSchema,
  type UsersApi,
} from './contract';

/** UsersApi backed by the Studipod REST API. Every call carries the access token. */
export function createHttpUsersApi(http: HttpClient): UsersApi {
  const get = <T extends z.ZodType>(path: string, schema: T) =>
    http.request(path, { authenticated: true, schema });
  const post = <T extends z.ZodType>(path: string, schema: T, body?: unknown) =>
    http.request(path, { method: 'POST', authenticated: true, body, schema });

  return {
    listUsers: (query) => get(E.list(query), userListSchema),
    filterOptions: () => get(E.filters, userFilterOptionsSchema),
    deactivationRequests: () => get(E.deactivationRequests, z.array(deactivationRequestSchema)),
    getUser: (id) => get(E.user(id), userProfileSchema),
    startAction: (userId, input) => post(E.startAction(userId), challengeSchema, input),
    resendCode: (challengeId) => post(E.resendCode(challengeId), codeResentSchema),
    confirmAction: (challengeId, code) =>
      post(E.confirmAction(challengeId), actionResultSchema, { code }),
    hideContact: async (userId) => {
      await http.request(E.hideContact(userId), { method: 'DELETE', authenticated: true });
    },
    declineDeactivation: async (userId, message) => {
      await http.request(E.declineDeactivation(userId), {
        method: 'POST',
        authenticated: true,
        body: { message },
      });
    },
    changePlan: (userId, input) =>
      http.request(E.plan(userId), {
        method: 'PATCH',
        authenticated: true,
        body: input,
        schema: planChangeSchema,
      }),
  };
}
