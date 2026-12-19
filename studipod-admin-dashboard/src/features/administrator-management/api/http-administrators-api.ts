import type { z } from 'zod';

import type { HttpClient } from '@/services/http/http-client';

import {
  ADMINISTRATORS_ENDPOINTS as E,
  administratorDetailSchema,
  administratorPageSchema,
  invitationInfoSchema,
  teamChallengeSchema,
  teamConfirmResultSchema,
  type AdministratorChange,
  type AdministratorsApi,
  type InvitationsApi,
} from './contract';

function changePath(change: AdministratorChange): string {
  switch (change.kind) {
    case 'changeRole':
      return E.changeRole(change.id);
    case 'suspend':
      return E.suspend(change.id);
    case 'reactivate':
      return E.reactivate(change.id);
    case 'remove':
      return E.remove(change.id);
  }
}

function changeBody(change: AdministratorChange): object {
  return change.kind === 'changeRole'
    ? { roleId: change.roleId, reason: change.reason }
    : { reason: change.reason };
}

/** AdministratorsApi backed by the Studipod REST API. Every call carries the access token. */
export function createHttpAdministratorsApi(http: HttpClient): AdministratorsApi {
  const post = <T extends z.ZodType>(path: string, body: object | undefined, schema: T) =>
    http.request(path, { method: 'POST', authenticated: true, body, schema });

  return {
    listAdministrators: (query) =>
      http.request(E.list(query), { authenticated: true, schema: administratorPageSchema }),
    getAdministrator: (id) =>
      http.request(E.administrator(id), { authenticated: true, schema: administratorDetailSchema }),
    invite: (input) => post(E.invite, input, teamChallengeSchema),
    change: (change) => post(changePath(change), changeBody(change), teamChallengeSchema),
    resendInvite: (id) => post(E.resendInvite(id), undefined, administratorDetailSchema),
    // 204: no body to read.
    revokeInvite: async (id) => {
      await http.request(E.revokeInvite(id), { method: 'POST', authenticated: true });
    },
    confirmChallenge: (challengeId, code) =>
      post(E.confirm(challengeId), { code }, teamConfirmResultSchema),
    resendChallenge: (challengeId) =>
      post(E.resendCode(challengeId), undefined, teamChallengeSchema),
  };
}

/** The public invitation endpoints: no access token. */
export function createHttpInvitationsApi(http: HttpClient): InvitationsApi {
  return {
    validateInvitation: (token) =>
      http.request(E.validateInvitation, {
        method: 'POST',
        body: { token },
        schema: invitationInfoSchema,
      }),
    acceptInvitation: async (token, password) => {
      await http.request(E.acceptInvitation, { method: 'POST', body: { token, password } });
    },
  };
}
