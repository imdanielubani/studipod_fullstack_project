import type { z } from 'zod';

import { userListSchema } from '@/features/user-management/api/contract';
import type { HttpClient } from '@/services/http/http-client';

import {
  FACTOR_KEYS,
  MATCHING_ENDPOINTS as E,
  activitySchema,
  checkResultSchema,
  requestLogSchema,
  settingsResponseSchema,
  userMatchingSchema,
  type MatchingApi,
  type MatchingSettings,
} from './contract';

/**
 * Only the weights the backend scores on. It refuses any other (such as the removed
 * `profession` weight), so a stray key in a draft never reaches it.
 */
function outgoing(settings: MatchingSettings): MatchingSettings {
  const weights = Object.fromEntries(
    FACTOR_KEYS.map((key) => [key, settings.weights[key]]),
  ) as MatchingSettings['weights'];
  return { ...settings, weights };
}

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
    saveSettings: (settings) => call(E.settings, settingsResponseSchema, 'PUT', outgoing(settings)),
    check: (input) =>
      call(
        E.check,
        checkResultSchema,
        'POST',
        input.settings ? { ...input, settings: outgoing(input.settings) } : input,
      ),
    getActivity: (query) => call(E.activity(query), activitySchema),
    listRequests: (query) => call(E.requests(query), requestLogSchema),
    exportRequests: (query) => http.requestText(E.exportRequests(query), { authenticated: true }),
    getUserMatching: (id) => call(E.userMatching(id), userMatchingSchema),
    searchCandidates: async (term) => {
      const list = await call(E.searchUsers(term), userListSchema);
      return list.items.map((row) => ({
        id: row.id,
        name: row.name,
        initials: row.initials,
        photoUrl: row.photoUrl,
        maskedEmail: row.maskedEmail,
        profession: row.profession,
        country: row.country?.name ?? null,
      }));
    },
  };
}
