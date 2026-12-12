import type { z } from 'zod';

import { userListSchema } from '@/features/user-management/api/contract';
import type { HttpClient } from '@/services/http/http-client';

import {
  MATCHING_ENDPOINTS as E,
  activitySchema,
  checkResultSchema,
  requestLogSchema,
  settingsResponseSchema,
  userMatchingSchema,
  type MatchingApi,
} from './contract';

/** MatchingApi backed by the StudiPod REST API. Every call carries the access token. */
export function createHttpMatchingApi(http: HttpClient): MatchingApi {
  const call = <T extends z.ZodType>(
    path: string,
    schema: T,
    method: 'GET' | 'POST' | 'PUT' = 'GET',
    body?: unknown,
  ) => http.request(path, { method, authenticated: true, body, schema });

  return {
    getSettings: () => call(E.settings, settingsResponseSchema),
    saveSettings: (settings) => call(E.settings, settingsResponseSchema, 'PUT', settings),
    check: (input) => call(E.check, checkResultSchema, 'POST', input),
    getActivity: (period) => call(E.activity(period), activitySchema),
    listRequests: (query) => call(E.requests(query), requestLogSchema),
    exportRequests: (query) => http.requestText(E.exportRequests(query), { authenticated: true }),
    getUserMatching: (id) => call(E.userMatching(id), userMatchingSchema),
    searchCandidates: async (term) => {
      const list = await call(E.searchUsers(term), userListSchema);
      return list.items.map((row) => ({
        id: row.id,
        name: row.name,
        initials: row.initials,
        maskedEmail: row.maskedEmail,
        profession: row.profession,
        country: row.country?.name ?? null,
      }));
    },
  };
}
