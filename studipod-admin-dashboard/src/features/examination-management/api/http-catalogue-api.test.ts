import { describe, expect, it, vi } from 'vitest';

import type { HttpClient } from '@/services/http/http-client';

import { createHttpCatalogueApi } from './http-catalogue-api';

function fakeClient() {
  const request = vi.fn().mockResolvedValue(undefined);
  return { api: createHttpCatalogueApi({ request } as unknown as HttpClient), request };
}

type Call = [
  string,
  { method?: string; body?: unknown; authenticated?: boolean; schema?: unknown },
];

function lastCall(request: ReturnType<typeof vi.fn>): Call {
  return request.mock.calls.at(-1) as Call;
}

describe('createHttpCatalogueApi', () => {
  it('reads lists with the access token and a response schema', async () => {
    const { api, request } = fakeClient();
    await api.listExams();
    const [path, options] = lastCall(request);
    expect(path).toBe('admin/catalogue/exams');
    expect(options.method).toBeUndefined();
    expect(options.authenticated).toBe(true);
    expect(options.schema).toBeDefined();
  });

  it.each([
    [
      'createExam',
      (a: ReturnType<typeof fakeClient>['api']) =>
        a.createExam({ name: 'SQE2', countryCode: 'GB', live: false }),
      'POST',
      'admin/catalogue/exams',
      { name: 'SQE2', countryCode: 'GB', live: false },
    ],
    [
      'updateExam',
      (a: ReturnType<typeof fakeClient>['api']) => a.updateExam('gb-sqe1', { name: 'SQE 1' }),
      'PATCH',
      'admin/catalogue/exams/gb-sqe1',
      { name: 'SQE 1' },
    ],
    [
      'hide exam',
      (a: ReturnType<typeof fakeClient>['api']) => a.setExamLive('gb-sqe1', false),
      'POST',
      'admin/catalogue/exams/gb-sqe1/hide',
      undefined,
    ],
    [
      'show exam',
      (a: ReturnType<typeof fakeClient>['api']) => a.setExamLive('gb-sqe1', true),
      'POST',
      'admin/catalogue/exams/gb-sqe1/show',
      undefined,
    ],
    [
      'deleteExam',
      (a: ReturnType<typeof fakeClient>['api']) => a.deleteExam('gb-sqe1'),
      'DELETE',
      'admin/catalogue/exams/gb-sqe1',
      undefined,
    ],
    [
      'updateProfession',
      (a: ReturnType<typeof fakeClient>['api']) => a.updateProfession('dentist', { popular: true }),
      'PATCH',
      'admin/catalogue/professions/dentist',
      { popular: true },
    ],
    [
      'reorderLevels',
      (a: ReturnType<typeof fakeClient>['api']) => a.reorderLevels(['b', 'a']),
      'PUT',
      'admin/catalogue/education-levels/order',
      { ids: ['b', 'a'] },
    ],
    [
      'renameGroup',
      (a: ReturnType<typeof fakeClient>['api']) => a.renameGroup('health', 'Healthcare'),
      'PATCH',
      'admin/catalogue/profession-groups/health',
      { name: 'Healthcare' },
    ],
    [
      'hide language',
      (a: ReturnType<typeof fakeClient>['api']) => a.setLanguageLive('ur', false),
      'POST',
      'admin/catalogue/languages/ur/hide',
      undefined,
    ],
    [
      'hide country',
      (a: ReturnType<typeof fakeClient>['api']) => a.setCountryHidden('FR', true),
      'POST',
      'admin/catalogue/countries/FR/hide',
      undefined,
    ],
    [
      'createRegion',
      (a: ReturnType<typeof fakeClient>['api']) =>
        a.createRegion('GB', { name: 'Kent', timezones: [{ id: 'Europe/London' }] }),
      'POST',
      'admin/catalogue/countries/GB/regions',
      { name: 'Kent', timezones: [{ id: 'Europe/London' }] },
    ],
    [
      'deleteRegion',
      (a: ReturnType<typeof fakeClient>['api']) => a.deleteRegion('reg_1'),
      'DELETE',
      'admin/catalogue/regions/reg_1',
      undefined,
    ],
    [
      'addRequest',
      (a: ReturnType<typeof fakeClient>['api']) =>
        a.addRequest('req_1', { name: 'MRCEM Primary', countryCode: 'GB', notify: true }),
      'POST',
      'admin/catalogue/requests/req_1/add',
      { name: 'MRCEM Primary', countryCode: 'GB', notify: true },
    ],
    [
      'matchRequest',
      (a: ReturnType<typeof fakeClient>['api']) =>
        a.matchRequest('req_1', { itemId: 'nurse-or-midwife' }),
      'POST',
      'admin/catalogue/requests/req_1/match',
      { itemId: 'nurse-or-midwife' },
    ],
    [
      'declineRequest',
      (a: ReturnType<typeof fakeClient>['api']) =>
        a.declineRequest('req_1', { reason: 'spam-or-unclear', notify: false }),
      'POST',
      'admin/catalogue/requests/req_1/decline',
      { reason: 'spam-or-unclear', notify: false },
    ],
  ] as const)('%s sends %s to the right path', async (_name, call, method, path, body) => {
    const fake = fakeClient();
    await call(fake.api);
    const [calledPath, options] = lastCall(fake.request);
    expect(calledPath).toBe(path);
    expect(options).toMatchObject({ method, authenticated: true });
    expect(options.body).toEqual(body);
  });

  it('lists requests by tab and reads the counts', async () => {
    const { api, request } = fakeClient();
    await api.listRequests('added');
    expect(lastCall(request)[0]).toBe('admin/catalogue/requests?status=added');
    await api.requestCounts();
    expect(lastCall(request)[0]).toBe('admin/catalogue/requests/counts');
  });
});
