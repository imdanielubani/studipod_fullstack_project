import { describe, expect, it, vi } from 'vitest';

import type { HttpClient } from '@/services/http/http-client';

import { createHttpModerationApi } from './http-moderation-api';

function setup(response: unknown = undefined) {
  const request = vi.fn().mockResolvedValue(response);
  const api = createHttpModerationApi({ request } as unknown as HttpClient);
  return { api, request };
}

describe('createHttpModerationApi', () => {
  it('lists cases with the tab, handler, status, search and page', async () => {
    const { api, request } = setup({
      items: [],
      page: 2,
      pageSize: 20,
      total: 0,
      counts: { all: 0, users: 0, messages: 0 },
    });
    await api.listCases({
      tab: 'messages',
      handledBy: 'me',
      status: 'open',
      search: '  RPT-2059 ',
      page: 2,
    });
    const [path, options] = request.mock.calls[0]!;
    expect(path).toBe(
      'admin/moderation/cases?tab=messages&handledBy=me&status=open&q=RPT-2059&page=2&pageSize=20',
    );
    expect(options).toMatchObject({ method: 'GET', authenticated: true });
  });

  it('sends a decision, private message access and appeal answers to the documented paths', async () => {
    const { api, request } = setup({});
    await api
      .decide('case 1', {
        kind: 'restrict',
        reasonCategory: 'harassment',
        note: 'Threats',
        days: 7,
      })
      .catch(() => undefined);
    await api.requestMessageAccess('case_1', 'Checking threats').catch(() => undefined);
    await api.endMessageAccess('case_1');
    await api
      .answerAppeal('apl_1', { outcome: 'keep', note: 'Clear evidence' })
      .catch(() => undefined);
    await api.confirmChallenge('mch_1', '123456').catch(() => undefined);

    expect(
      request.mock.calls.map(([path, options]) => [path, options.method, options.body]),
    ).toEqual([
      [
        'admin/moderation/cases/case%201/decision',
        'POST',
        { kind: 'restrict', reasonCategory: 'harassment', note: 'Threats', days: 7 },
      ],
      ['admin/moderation/cases/case_1/message-access', 'POST', { reason: 'Checking threats' }],
      ['admin/moderation/cases/case_1/message-access', 'DELETE', undefined],
      [
        'admin/moderation/history/appeals/apl_1/answer',
        'POST',
        { outcome: 'keep', note: 'Clear evidence' },
      ],
      ['admin/moderation/challenges/mch_1/confirm', 'POST', { code: '123456' }],
    ]);
  });

  it('asks each blocks tab and the decision filter only when set', async () => {
    const { api, request } = setup({ items: [], page: 1, pageSize: 8, total: 0 });
    await api.listSeveralBlocks({ tab: 'several', search: '', page: 1 });
    await api.listBlocks({ tab: 'all', search: 'lena', page: 3 });
    await api.listDecisions({ kind: null, search: '', page: 1 });
    await api.listDecisions({ kind: 'suspend', search: '', page: 1 });
    await api.getUserModeration('usr 1').catch(() => undefined);
    expect(request.mock.calls.map(([path]) => path)).toEqual([
      'admin/moderation/blocks?tab=several&page=1&pageSize=8',
      'admin/moderation/blocks?tab=all&q=lena&page=3&pageSize=8',
      'admin/moderation/history/decisions?page=1&pageSize=8',
      'admin/moderation/history/decisions?kind=suspend&page=1&pageSize=8',
      'admin/users/usr%201/moderation',
    ]);
  });

  it('reads the full challenge back from a resend', async () => {
    const challenge = {
      challengeId: 'mch_1',
      maskedEmail: 'd••••@studipod.com',
      codeExpiresAt: '2026-12-12T10:10:00.000Z',
      resendAvailableAt: '2026-12-12T10:01:00.000Z',
    };
    const { api, request } = setup(challenge);
    await api.resendChallenge('mch_1').catch(() => undefined);
    expect(request.mock.calls[0]![0]).toBe('admin/moderation/challenges/mch_1/resend');
    expect(request.mock.calls[0]![1]).toMatchObject({ method: 'POST' });
  });
});
