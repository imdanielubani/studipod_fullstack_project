import type { HttpClient } from '@/services/http/http-client';

import {
  ROLES_ENDPOINTS as E,
  permissionCatalogueSchema,
  roleDetailSchema,
  rolePageSchema,
  teamChallengeSchema,
  type RolesApi,
} from './contract';

/** RolesApi backed by the Studipod REST API. Every call carries the access token. */
export function createHttpRolesApi(http: HttpClient): RolesApi {
  return {
    listRoles: (query) =>
      http.request(E.list(query), { authenticated: true, schema: rolePageSchema }),
    getCatalogue: () =>
      http.request(E.catalogue, { authenticated: true, schema: permissionCatalogueSchema }),
    getRole: (id) => http.request(E.role(id), { authenticated: true, schema: roleDetailSchema }),
    createRole: ({ name, description, permissions }) =>
      http.request(E.create, {
        method: 'POST',
        authenticated: true,
        body: { name, description: description.trim(), permissions },
        schema: roleDetailSchema,
      }),
    updateRole: (id, { name, description, permissions, reason }) =>
      http.request(E.role(id), {
        method: 'PATCH',
        authenticated: true,
        body: { name, description: description.trim(), permissions, reason },
        schema: teamChallengeSchema,
      }),
    deleteRole: (id, { reason, reassignToRoleId }) =>
      http.request(E.delete(id), {
        method: 'POST',
        authenticated: true,
        body: { reason, ...(reassignToRoleId ? { reassignToRoleId } : {}) },
        schema: teamChallengeSchema,
      }),
  };
}
