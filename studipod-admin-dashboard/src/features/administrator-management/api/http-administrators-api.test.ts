import { describe, expect, it, vi } from 'vitest';

import type { HttpClient } from '@/services/http/http-client';

import {
  ADMINISTRATORS_ENDPOINTS,
  DEFAULT_ADMINISTRATOR_QUERY,
  administratorDetailSchema,
  administratorPageSchema,
  invitationInfoSchema,
  teamChallengeSchema,
  teamConfirmResultSchema,
} from './contract';
import { createHttpAdministratorsApi, createHttpInvitationsApi } from './http-administrators-api';

function client() {
  const request = vi.fn().mockResolvedValue({});
  return { http: { request } as unknown as HttpClient, request };
}

const post = (body: object | undefined, schema: unknown) => ({
  method: 'POST',
  authenticated: true,
  body,
  schema,
});

describe('ADMINISTRATORS_ENDPOINTS', () => {
  it('builds the list address with only the filters that are on', () => {
    expect(ADMINISTRATORS_ENDPOINTS.list(DEFAULT_ADMINISTRATOR_QUERY)).toBe('admin/administrators');
    expect(
      ADMINISTRATORS_ENDPOINTS.list({ status: 'no_role', search: ' kemi ', roleId: 'r1', page: 3 }),
    ).toBe('admin/administrators?q=kemi&status=no_role&roleId=r1&page=3');
  });

  it('encodes ids in the paths', () => {
    expect(ADMINISTRATORS_ENDPOINTS.suspend('a/1')).toBe('admin/administrators/a%2F1/suspend');
    expect(ADMINISTRATORS_ENDPOINTS.confirm('c 1')).toBe('admin/team/challenges/c%201/confirm');
  });
});

describe('createHttpAdministratorsApi', () => {
  it('reads the list and one administrator with the access token', async () => {
    const { http, request } = client();
    const api = createHttpAdministratorsApi(http);
    await api.listAdministrators(DEFAULT_ADMINISTRATOR_QUERY);
    await api.getAdministrator('a1');
    expect(request.mock.calls).toEqual([
      ['admin/administrators', { authenticated: true, schema: administratorPageSchema }],
      ['admin/administrators/a1', { authenticated: true, schema: administratorDetailSchema }],
    ]);
  });

  it('posts the invitation and every change with its reason', async () => {
    const { http, request } = client();
    const api = createHttpAdministratorsApi(http);
    const invite = {
      firstName: 'Kemi',
      lastName: 'Adeyemi',
      email: 'k@studipod.com',
      roleId: 'r1',
    };
    await api.invite(invite);
    await api.change({ kind: 'changeRole', id: 'a1', roleId: 'r2', reason: 'why' });
    await api.change({ kind: 'suspend', id: 'a1', reason: 'r1' });
    await api.change({ kind: 'reactivate', id: 'a1', reason: 'r2' });
    await api.change({ kind: 'remove', id: 'a1', reason: 'r3' });
    expect(request.mock.calls).toEqual([
      ['admin/administrators/invitations', post(invite, teamChallengeSchema)],
      ['admin/administrators/a1/role', post({ roleId: 'r2', reason: 'why' }, teamChallengeSchema)],
      ['admin/administrators/a1/suspend', post({ reason: 'r1' }, teamChallengeSchema)],
      ['admin/administrators/a1/reactivate', post({ reason: 'r2' }, teamChallengeSchema)],
      ['admin/administrators/a1/remove', post({ reason: 'r3' }, teamChallengeSchema)],
    ]);
  });

  it('resends and revokes invitations, and confirms or resends codes', async () => {
    const { http, request } = client();
    const api = createHttpAdministratorsApi(http);
    await api.resendInvite('a1');
    await api.revokeInvite('a1');
    await api.confirmChallenge('c1', '123456');
    await api.resendChallenge('c1');
    expect(request.mock.calls).toEqual([
      ['admin/administrators/a1/invitation/resend', post(undefined, administratorDetailSchema)],
      ['admin/administrators/a1/invitation/revoke', { method: 'POST', authenticated: true }],
      ['admin/team/challenges/c1/confirm', post({ code: '123456' }, teamConfirmResultSchema)],
      ['admin/team/challenges/c1/resend', post(undefined, teamChallengeSchema)],
    ]);
  });
});

describe('createHttpInvitationsApi', () => {
  it('validates and accepts without the access token', async () => {
    const { http, request } = client();
    const api = createHttpInvitationsApi(http);
    await api.validateInvitation('t1');
    await api.acceptInvitation('t1', 'A long passphrase!');
    expect(request.mock.calls).toEqual([
      [
        'admin/auth/invitations/validate',
        { method: 'POST', body: { token: 't1' }, schema: invitationInfoSchema },
      ],
      [
        'admin/auth/invitations/accept',
        { method: 'POST', body: { token: 't1', password: 'A long passphrase!' } },
      ],
    ]);
  });
});
