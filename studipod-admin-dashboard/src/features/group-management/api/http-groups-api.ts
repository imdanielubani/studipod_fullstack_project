import type { HttpClient } from '@/services/http/http-client';

import {
  GROUPS_ENDPOINTS as E,
  groupDetailSchema,
  groupPageSchema,
  groupsSummarySchema,
  type GroupsApi,
} from './contract';

/** GroupsApi backed by the Studipod REST API. Every call carries the access token. */
export function createHttpGroupsApi(http: HttpClient): GroupsApi {
  const change = (path: string, body: object) =>
    http.request(path, { method: 'POST', authenticated: true, body, schema: groupDetailSchema });

  return {
    getSummary: () => http.request(E.summary, { authenticated: true, schema: groupsSummarySchema }),
    listGroups: (query) =>
      http.request(E.list(query), { authenticated: true, schema: groupPageSchema }),
    getGroup: (id) => http.request(E.group(id), { authenticated: true, schema: groupDetailSchema }),
    suspend: (id, reason) => change(E.suspend(id), { reason }),
    restore: (id, reason) => change(E.restore(id), { reason }),
    deleteGroup: (id, reason) => change(E.delete(id), { reason }),
    removeMember: (id, userId, reason) => change(E.removeMember(id, userId), { reason }),
    transfer: (id, userId, reason) => change(E.transfer(id), { userId, reason }),
    // No schema: the API may answer 204 or with the group; the page reloads it either way.
    resolveReport: (id, reportId, note) =>
      http.request(E.resolveReport(id, reportId), {
        method: 'POST',
        authenticated: true,
        body: { note },
      }),
  };
}
