import { describe, expect, it, vi } from 'vitest';

import type { HttpClient } from '@/services/http/http-client';

import {
  DEFAULT_GROUP_QUERY,
  GROUPS_ENDPOINTS,
  groupDetailSchema,
  groupPageSchema,
  groupsSummarySchema,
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
    expect(GROUPS_ENDPOINTS.resolveReport('g/1', 'r 2')).toBe(
      'admin/groups/g%2F1/reports/r%202/resolve',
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

  it('reads the summary for the sidebar badge with the access token', async () => {
    const { http, request } = client();
    await createHttpGroupsApi(http).getSummary();
    expect(request).toHaveBeenCalledWith('admin/groups/summary', {
      authenticated: true,
      schema: groupsSummarySchema,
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

  it('resolves a report with its note, without reading the body (200 or 204)', async () => {
    const { http, request } = client();
    await createHttpGroupsApi(http).resolveReport('g1', 'r1', 'Name changed');
    expect(request).toHaveBeenCalledWith('admin/groups/g1/reports/r1/resolve', {
      method: 'POST',
      authenticated: true,
      body: { note: 'Name changed' },
    });
  });
});

describe('groupDetailSchema', () => {
  it('reads group reports, and older responses without them as none', () => {
    const shape = groupDetailSchema.shape;
    expect(shape.groupReports.parse(undefined)).toEqual([]);
    const report = {
      id: 'r1',
      reason: 'spam',
      details: null,
      status: 'resolved',
      createdAt: '2026-12-10T10:00:00.000Z',
      reporter: { id: 'u1', fullName: 'Aisha Khan', initials: 'AK', reference: 'usr_1' },
      resolvedAt: '2026-12-11T10:00:00.000Z',
      resolvedBy: { id: 'adm_1', fullName: 'Daniel Ubani' },
      resolutionNote: 'Advert removed.',
    };
    // An API from before profile photos leaves photoUrl out: it reads as no photo.
    expect(shape.groupReports.parse([report])).toEqual([
      { ...report, reporter: { ...report.reporter, photoUrl: null } },
    ]);
    const withPhoto = {
      ...report,
      reporter: { ...report.reporter, photoUrl: 'https://media.studipod.com/users/u1/photo.webp' },
    };
    expect(shape.groupReports.parse([withPhoto])).toEqual([withPhoto]);
    expect(() => shape.groupReports.parse([{ ...report, reason: 'fake' }])).toThrow();
  });
});
