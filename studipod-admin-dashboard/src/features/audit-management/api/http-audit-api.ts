import { fileNameFromDisposition, type HttpClient } from '@/services/http/http-client';

import {
  AUDIT_ENDPOINTS as E,
  auditDetailSchema,
  auditFilterOptionsSchema,
  auditPageSchema,
  type AuditApi,
  type AuditExport,
} from './contract';

function exportOf(text: string, headers: Headers): AuditExport {
  const total = Number.parseInt(headers.get('X-Total-Rows') ?? '', 10);
  return {
    csv: text,
    fileName: fileNameFromDisposition(headers.get('Content-Disposition')),
    totalRows: Number.isFinite(total) && total >= 0 ? total : null,
    truncated: headers.get('X-Truncated')?.trim().toLowerCase() === 'true',
  };
}

/** AuditApi backed by the Studipod REST API. Every call carries the access token. */
export function createHttpAuditApi(http: HttpClient): AuditApi {
  return {
    listEvents: (query) =>
      http.request(E.list(query), { authenticated: true, schema: auditPageSchema }),
    getFilterOptions: () =>
      http.request(E.filters(), { authenticated: true, schema: auditFilterOptionsSchema }),
    getEvent: (id) => http.request(E.event(id), { authenticated: true, schema: auditDetailSchema }),
    // Building the file can take a while for a long log.
    exportCsv: async (filters) => {
      const file = await http.requestTextDownload(E.export(filters), {
        authenticated: true,
        timeoutMs: 60_000,
      });
      return exportOf(file.text, file.headers);
    },
  };
}
