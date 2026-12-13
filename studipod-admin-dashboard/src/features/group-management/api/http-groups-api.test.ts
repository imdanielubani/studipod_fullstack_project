import { describe, expect, it, vi } from 'vitest';

import type { HttpClient } from '@/services/http/http-client';

import {
  DEFAULT_GROUP_QUERY,
  GROUPS_ENDPOINTS,
  groupDetailSchema,
  groupPageSchema,
} from './contract';
import { createHttpGroupsApi } from './http-groups-api';

function client() {
  const request = vi.fn().mockResolvedValue({});
  return { http: { request } as unknown as HttpClient, request };
}

describe('GROUPS_ENDPOINTS', () => {
  it('builds the list address with only the filters that are on', () => {
    expect(GROUPS_ENDPOINTS.list(DEFAULT_GROUP_QUERY)).toBe('admin/groups');
    expect(
      GROUPS_ENDPOINTS.list({
        status: 'suspended',
        search: '  lagos ',
        examId: 'plab-1',
        visibility: 'inviteOnly',
        page: 2,
      }),
    ).toBe('admin/groups?search=lagos&status=suspended&examId=plab-1&visibility=inviteOnly&page=2');
  });

  it('encodes ids in the paths', () => {
    expect(GROUPS_ENDPOINTS.removeMember('g/1', 'u 2')).toBe(
      'admin/groups/g%2F1/members/u%202/remove',
    );
  });
});

describe('createHttpGroupsApi', () => {
  it('reads the list and a group with the access token', async () => {
    const { http, request } = client();
    const api = createHttpGroupsApi(http);
    await api.listGroups(DEFAULT_GROUP_QUERY);
    await api.getGroup('g1');
    expect(request).toHaveBeenNthCalledWith(1, 'admin/groups', {
      authenticated: true,
      schema: groupPageSchema,
    });
    expect(request).toHaveBeenNthCalledWith(2, 'admin/groups/g1', {
      authenticated: true,
      schema: groupDetailSchema,
    });
  });

  it('posts every change with its reason', async () => {
    const { http, request } = client();
    const api = createHttpGroupsApi(http);
    await api.suspend('g1', 'r1');
    await api.restore('g1', 'r2');
    await api.deleteGroup('g1', 'r3');
    await api.removeMember('g1', 'u1', 'r4');
    await api.transfer('g1', 'u2', 'r5');
    const post = (body: object) => ({
      method: 'POST',
      authenticated: true,
      body,
      schema: groupDetailSchema,
    });
    expect(request.mock.calls).toEqual([
      ['admin/groups/g1/suspend', post({ reason: 'r1' })],
      ['admin/groups/g1/restore', post({ reason: 'r2' })],
      ['admin/groups/g1/delete', post({ reason: 'r3' })],
      ['admin/groups/g1/members/u1/remove', post({ reason: 'r4' })],
      ['admin/groups/g1/transfer', post({ userId: 'u2', reason: 'r5' })],
    ]);
  });
});
