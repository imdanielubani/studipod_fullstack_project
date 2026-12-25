import type { HttpClient } from '@/services/http/http-client';

import {
  RESOURCES_ENDPOINTS as E,
  downloaderPageSchema,
  downloadLinkSchema,
  resourceDetailSchema,
  resourceOptionsSchema,
  resourcePageSchema,
  resourcesSummarySchema,
  uploadTicketSchema,
  type ResourcesApi,
} from './contract';
import { putToStorage } from './upload';

/** ResourcesApi backed by the Studipod REST API. Every call carries the access token. */
export function createHttpResourcesApi(http: HttpClient): ResourcesApi {
  const post = (path: string, body?: object) =>
    http.request(path, { method: 'POST', authenticated: true, body, schema: resourceDetailSchema });

  return {
    getSummary: () =>
      http.request(E.summary, { authenticated: true, schema: resourcesSummarySchema }),
    getOptions: () =>
      http.request(E.options, { authenticated: true, schema: resourceOptionsSchema }),
    listResources: (query) =>
      http.request(E.list(query), { authenticated: true, schema: resourcePageSchema }),
    getResource: (id) =>
      http.request(E.resource(id), { authenticated: true, schema: resourceDetailSchema }),
    listDownloaders: (id, page) =>
      http.request(E.downloaders(id, page), { authenticated: true, schema: downloaderPageSchema }),
    startUpload: (file) =>
      http.request(E.uploads, {
        method: 'POST',
        authenticated: true,
        body: file,
        schema: uploadTicketSchema,
      }),
    sendFile: putToStorage,
    createResource: (input) => post(E.create, input),
    updateResource: (id, edit) =>
      http.request(E.resource(id), {
        method: 'PATCH',
        authenticated: true,
        body: edit,
        schema: resourceDetailSchema,
      }),
    removeResource: (id, reason) => post(E.remove(id), { reason }),
    restoreResource: (id, reason) => post(E.restore(id), { reason }),
    downloadLink: (id) =>
      http.request(E.download(id), {
        method: 'POST',
        authenticated: true,
        schema: downloadLinkSchema,
      }),
    resolveReport: (id, reportId, note) => post(E.resolveReport(id, reportId), { note }),
  };
}
