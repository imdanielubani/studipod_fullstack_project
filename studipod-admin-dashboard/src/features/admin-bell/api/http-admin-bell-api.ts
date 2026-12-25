import type { HttpClient } from '@/services/http/http-client';

import {
  ADMIN_BELL_ENDPOINTS as ENDPOINTS,
  bellPageSchema,
  bellUnreadSchema,
  type AdminBellApi,
} from './contract';

export function createHttpAdminBellApi(http: HttpClient): AdminBellApi {
  return {
    list: (before) =>
      http.request(ENDPOINTS.list(before), { authenticated: true, schema: bellPageSchema }),
    markRead: (id) =>
      http.request(ENDPOINTS.read(id), {
        method: 'POST',
        authenticated: true,
        schema: bellUnreadSchema,
      }),
    markAllRead: () =>
      http.request(ENDPOINTS.readAll, {
        method: 'POST',
        authenticated: true,
        schema: bellUnreadSchema,
      }),
  };
}
