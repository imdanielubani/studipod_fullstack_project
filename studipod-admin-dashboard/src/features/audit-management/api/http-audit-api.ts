import type { HttpClient } from '@/services/http/http-client';

import {
  AUDIT_ENDPOINTS as E,
  auditDetailSchema,
  auditFilterOptionsSchema,
  auditPageSchema,
  type AuditApi,
} from './contract';

/** AuditApi backed by the Studipod REST API. Every call carries the access token. */
export function createHttpAuditApi(http: HttpClient): AuditApi {
  return {
    listEvents: (query) =>
      http.request(E.list(query), { authenticated: true, schema: auditPageSchema }),
    getFilterOptions: () =>
      http.request(E.filters(), { authenticated: true, schema: auditFilterOptionsSchema }),
    getEvent: (id) => http.request(E.event(id), { authenticated: true, schema: auditDetailSchema }),
    // Building the file can take a while for a long log.
    exportCsv: (filters) =>
      http.requestText(E.export(filters), { authenticated: true, timeoutMs: 60_000 }),
  };
}
