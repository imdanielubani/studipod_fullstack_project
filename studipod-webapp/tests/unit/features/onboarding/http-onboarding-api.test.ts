import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createHttpOnboardingApi } from '@/features/onboarding/api/http-onboarding-api';
import { useSessionStore } from '@/stores/session-store';

const BASE = 'http://api.test/api/v1';

const PROGRESS = {
  currentStep: 'location',
  completedSteps: ['welcome'],
  summaries: {},
  completion: 10,
  answers: {},
  isFinished: false,
  hasPhoto: false,
};

const SESSION = {
  accessToken: 'current',
  accessTokenExpiresAt: '2026-12-02T10:15:00.000Z',
  candidate: {
    id: 'c1',
    email: 'amara.okafor@example.com',
    firstName: 'Amara',
    lastName: 'Okafor',
    emailVerified: true,
    onboardingCompleted: false,
    homeIntroSeen: true,
  },
};

type Reply = { status: number; body?: unknown };

function serve(...replies: Reply[]) {
  const fetch = vi.fn(() => {
    const reply = replies.shift() ?? { status: 500 };
    return Promise.resolve(
      new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
        status: reply.status,
      }),
    );
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

function sent(fetch: ReturnType<typeof serve>, index: number) {
  const [url, init] = (fetch.mock.calls[index] ?? []) as unknown as [string, RequestInit];
  const headers = init.headers as Record<string, string>;
  return {
    url,
    method: init.method,
    body: init.body,
    authorization: headers.Authorization,
    contentType: headers['Content-Type'],
  };
}

const api = () => createHttpOnboardingApi(BASE);

beforeEach(() => {
  useSessionStore.setState({ session: SESSION });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createHttpOnboardingApi', () => {
  it('reads and saves progress with the access token', async () => {
    const fetch = serve(
      { status: 200, body: { data: PROGRESS } },
      { status: 200, body: { data: PROGRESS } },
      { status: 200, body: { data: PROGRESS } },
    );
    await expect(api().getProgress()).resolves.toEqual(PROGRESS);
    expect(sent(fetch, 0)).toMatchObject({
      url: `${BASE}/onboarding`,
      method: 'GET',
      authorization: 'Bearer current',
    });

    await api().saveStep('welcome', {});
    expect(sent(fetch, 1)).toMatchObject({
      url: `${BASE}/onboarding/steps/welcome`,
      method: 'PUT',
      body: undefined,
    });

    const location = {
      countries: ['GB'],
      homeCountry: 'GB',
      regionId: 'london',
      timezone: 'Europe/London',
    };
    await api().saveStep('location', location);
    expect(sent(fetch, 2)).toMatchObject({
      url: `${BASE}/onboarding/steps/location`,
      body: JSON.stringify(location),
      contentType: 'application/json',
    });
  });

  it('skips, restarts and finishes with suggested partners', async () => {
    const match = {
      id: 'p1',
      displayName: 'Chidi Okafor',
      profession: 'Medical doctor',
      city: 'Leeds',
      availability: 'free Tue & Thu evenings',
      matchPercent: 94,
      photoUrl: null,
    };
    const fetch = serve(
      { status: 200, body: { data: PROGRESS } },
      { status: 200, body: { data: PROGRESS } },
      {
        status: 200,
        body: { data: { progress: { ...PROGRESS, isFinished: true }, matches: [match] } },
      },
    );
    await api().skipStep('profession');
    await api().restart();
    const result = await api().finish();
    expect(sent(fetch, 0).url).toBe(`${BASE}/onboarding/steps/profession/skip`);
    expect(sent(fetch, 1).url).toBe(`${BASE}/onboarding/restart`);
    // An older API: an exact match, their exam left empty, no shared exams named.
    expect(result.matches).toEqual([
      { ...match, matchKind: 'exact', examName: '', categoryName: null, sharedExams: [] },
    ]);
    expect(result.progress.isFinished).toBe(true);
  });

  it('finishes with a related exam suggestion', async () => {
    const related = {
      id: 'p2',
      displayName: 'Amara Eze',
      profession: 'Medical doctor',
      city: 'London',
      availability: 'free Tue evenings',
      matchPercent: 79,
      photoUrl: null,
      matchKind: 'category',
      examName: 'Primary FRCA',
      categoryName: 'Anaesthetics',
      sharedExams: [],
    };
    serve({
      status: 200,
      body: { data: { progress: { ...PROGRESS, isFinished: true }, matches: [related] } },
    });
    expect((await api().finish()).matches).toEqual([related]);
  });

  it('loads catalogue lists without a token', async () => {
    useSessionStore.setState({ session: null });
    const fetch = serve(
      { status: 200, body: { data: [{ id: 'gb-final-frca', name: 'Final FRCA', country: 'GB' }] } },
      { status: 200, body: { data: { kind: 'region', regions: [] } } },
      { status: 200, body: { data: [{ id: 'medical-doctor', label: 'Medical doctor' }] } },
    );
    await api().listExams(['GB', 'US']);
    await api().listRegions('GB');
    await api().searchProfessions('doc tor');
    expect(sent(fetch, 0)).toMatchObject({
      url: `${BASE}/catalogue/exams?countries=GB%2CUS`,
      authorization: undefined,
    });
    expect(sent(fetch, 1).url).toBe(`${BASE}/catalogue/countries/GB/regions`);
    expect(sent(fetch, 2).url).toBe(`${BASE}/catalogue/professions?query=doc%20tor`);
  });

  it('lists profession categories, searches within one and looks up a profession', async () => {
    useSessionStore.setState({ session: null });
    const fetch = serve(
      { status: 200, body: { data: [{ id: 'health', label: 'Medical' }] } },
      { status: 200, body: { data: [{ id: 'software-engineer', label: 'Software engineer' }] } },
      {
        status: 200,
        body: { data: { id: 'radiographer', label: 'Radiographer', categoryId: 'health' } },
      },
      {
        status: 404,
        body: { error: { code: 'NOT_FOUND', message: 'Unknown profession.' } },
      },
    );

    expect(await api().listProfessionCategories()).toEqual([{ id: 'health', label: 'Medical' }]);
    await api().searchProfessions('soft', 'tech');
    expect(await api().getProfession('radiographer')).toEqual({
      id: 'radiographer',
      label: 'Radiographer',
      categoryId: 'health',
    });
    expect(await api().getProfession('gone')).toBeNull();

    expect(sent(fetch, 0).url).toBe(`${BASE}/catalogue/profession-categories`);
    expect(sent(fetch, 1).url).toBe(`${BASE}/catalogue/professions?query=soft&category=tech`);
    expect(sent(fetch, 2).url).toBe(`${BASE}/catalogue/professions/radiographer`);
  });

  it('uploads the photo as multipart without a JSON content type', async () => {
    const fetch = serve({ status: 200, body: { data: { ...PROGRESS, hasPhoto: true } } });
    const file = new File([new Uint8Array(8)], 'me.png', { type: 'image/png' });
    await expect(api().uploadPhoto(file)).resolves.toMatchObject({ hasPhoto: true });
    const request = sent(fetch, 0);
    expect(request).toMatchObject({ url: `${BASE}/onboarding/photo`, method: 'PUT' });
    expect(request.body).toBeInstanceOf(FormData);
    expect((request.body as FormData).get('photo')).toBe(file);
    expect(request.contentType).toBeUndefined();
  });

  it('refreshes once when the access token has expired', async () => {
    const fetch = serve(
      { status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'x' } } },
      { status: 200, body: { data: { ...SESSION, accessToken: 'fresh' } } },
      { status: 200, body: { data: PROGRESS } },
    );
    await expect(api().getProgress()).resolves.toEqual(PROGRESS);
    expect(sent(fetch, 1).url).toBe(`${BASE}/auth/refresh`);
    expect(sent(fetch, 2).authorization).toBe('Bearer fresh');
  });

  it('passes on answer errors from the backend', async () => {
    serve({
      status: 422,
      body: {
        error: {
          code: 'ONBOARDING_INVALID_ANSWER',
          message: 'x',
          details: [{ field: 'regionId', issue: 'unknownRegion' }],
        },
      },
    });
    await expect(
      api().saveStep('location', {
        countries: ['GB'],
        homeCountry: 'GB',
        regionId: 'nowhere',
        timezone: 'Europe/London',
      }),
    ).rejects.toMatchObject({
      status: 422,
      code: 'ONBOARDING_INVALID_ANSWER',
      fieldErrors: [{ field: 'regionId', issue: 'unknownRegion' }],
    });
  });

  it('marks the Home intro as seen on the account', async () => {
    const fetch = serve({ status: 204 });
    await expect(api().markHomeIntroSeen()).resolves.toBeUndefined();
    expect(sent(fetch, 0)).toMatchObject({
      url: `${BASE}/onboarding/home-intro/seen`,
      method: 'POST',
      authorization: 'Bearer current',
    });
  });
});
