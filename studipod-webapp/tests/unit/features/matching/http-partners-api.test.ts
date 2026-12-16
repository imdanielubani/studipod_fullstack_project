import { afterEach, describe, expect, it, vi } from 'vitest';

import { createHttpPartnersApi, discoverSearch } from '@/features/matching/api/http-partners-api';
import { createUnavailablePartnersApi } from '@/features/matching/api';
import { isApiError } from '@/lib/api/api-error';

const BASE = 'http://api.test/api/v1';

const PERSON = {
  id: '01937a1e-0000-7000-8000-000000000001',
  name: 'Ifeoma Nwosu',
  firstName: 'Ifeoma',
  initials: 'IN',
  photoUrl: null,
  profession: 'Medical doctor',
  city: 'Birmingham',
  gmtOffset: 0,
  match: 93,
};

const CARD = {
  ...PERSON,
  countryCode: 'GB',
  countryLabel: 'United Kingdom',
  localTime: '16:45',
  rating: 'excellent',
  isOnline: true,
  sessions: 0,
  joinedAt: '2026-03-01T00:00:00.000Z',
  examId: 'final-frca',
  examName: 'Final FRCA',
  reasons: [{ kind: 'check', text: 'Same exam: Final FRCA' }],
  relation: 'none',
};

const QUERY = {
  examId: 'final-frca',
  matchSchedule: true,
  timezone: 'near',
  language: null,
  country: null,
  q: '  Leeds ',
  sort: 'best',
  offset: 6,
  limit: 6,
} as const;

function serve(status: number, body: unknown) {
  const fetch = vi.fn(() =>
    Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status })),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

const call = (fetch: ReturnType<typeof serve>, index = 0) =>
  fetch.mock.calls[index] as unknown as [string, RequestInit];

afterEach(() => vi.unstubAllGlobals());

describe('discoverSearch', () => {
  it('sends only the filters in use and the search trimmed, never an education level', () => {
    const params = new URLSearchParams(discoverSearch(QUERY));
    // Matching is by exam: Discover has no education level filter.
    expect(params.has('education')).toBe(false);
    expect(params.get('q')).toBe('Leeds');
    expect(params.get('offset')).toBe('6');
    expect(params.has('language')).toBe(false);
    expect(params.has('country')).toBe(false);
  });

  it('leaves the exam out for all my exams', () => {
    const params = new URLSearchParams(
      discoverSearch({ ...QUERY, examId: null, matchSchedule: false }),
    );
    expect(params.has('examId')).toBe(false);
    expect(params.get('matchSchedule')).toBe('false');
  });

  it('asks for suggestions only when recommended, and never for Discover', () => {
    const discover = new URLSearchParams(discoverSearch(QUERY));
    const home = new URLSearchParams(discoverSearch({ ...QUERY, recommended: true }));
    expect(discover.has('recommended')).toBe(false);
    expect(home.get('recommended')).toBe('true');
  });

  it('sends My country as the country and never onlyMyCountry as well', () => {
    const params = new URLSearchParams(discoverSearch({ ...QUERY, country: 'GB' }));
    expect(params.get('country')).toBe('GB');
    expect(params.has('onlyMyCountry')).toBe(false);
  });
});

describe('createHttpPartnersApi', () => {
  it('reads a page of Discover', async () => {
    const fetch = serve(200, { data: { total: 7, items: [CARD] } });
    const page = await createHttpPartnersApi(BASE).discover(QUERY);
    expect(page.total).toBe(7);
    expect(page.items[0]?.name).toBe('Ifeoma Nwosu');
    // An older API without facets: the overview's options are used instead.
    expect(page.facets).toBeNull();
    expect(call(fetch)[0]).toMatch(`${BASE}/partners/discover?examId=final-frca`);
    expect(page.items[0]?.examName).toBe('Final FRCA');
  });

  it('reads all my exams, and a card from an older API without the exam name', async () => {
    const { examName: _examName, ...older } = CARD;
    const fetch = serve(200, { data: { total: 1, items: [older] } });
    const page = await createHttpPartnersApi(BASE).discover({
      ...QUERY,
      examId: null,
    });
    expect(call(fetch)[0]).toMatch(`${BASE}/partners/discover?matchSchedule=`);
    expect(page.items[0]?.examName).toBe('');
  });

  it('reads a related match with their exam and its category', async () => {
    serve(200, {
      data: {
        total: 1,
        items: [
          {
            ...CARD,
            matchKind: 'category',
            theirExamId: 'primary-frca',
            theirExamName: 'Primary FRCA',
            categoryName: 'Anaesthetics',
            reasons: [
              { kind: 'check', text: 'Preparing for a related exam: Primary FRCA (Anaesthetics)' },
            ],
          },
        ],
      },
    });
    const [card] = (await createHttpPartnersApi(BASE).discover(QUERY)).items;
    expect(card).toMatchObject({
      examId: 'final-frca',
      matchKind: 'category',
      theirExamId: 'primary-frca',
      theirExamName: 'Primary FRCA',
      categoryName: 'Anaesthetics',
    });
  });

  it('reads a card from an older API as an exact match on the viewer’s exam', async () => {
    serve(200, { data: { total: 1, items: [CARD, { ...CARD, id: 'other', matchKind: 'odd' }] } });
    const page = await createHttpPartnersApi(BASE).discover(QUERY);
    for (const card of page.items) {
      expect(card).toMatchObject({
        matchKind: 'exact',
        theirExamId: 'final-frca',
        theirExamName: 'Final FRCA',
        categoryName: null,
      });
    }
  });

  it('reads the exam’s facets and a card without a timezone', async () => {
    const facets = {
      languages: [{ code: 'en', label: 'English', count: 3 }],
      countries: [{ code: 'GB', label: 'United Kingdom', count: 3 }],
    };
    serve(200, {
      data: { total: 1, items: [{ ...CARD, gmtOffset: null, localTime: '' }], facets },
    });
    const page = await createHttpPartnersApi(BASE).discover(QUERY);
    expect(page.facets).toEqual(facets);
    expect(page.items[0]?.gmtOffset).toBeNull();
  });

  it('reads what the candidate is missing from the overview, offering everything if absent', async () => {
    const overview = {
      emailVerified: true,
      homeCountry: 'GB',
      myExams: [{ id: 'final-frca', name: 'Final FRCA' }],
      options: { educationLevels: [], languages: [], countries: [] },
      rules: {
        pageSize: 6,
        sortOptions: ['best'],
        discoverDefaults: { matchSchedule: true, timezone: 'near', onlyMyCountry: true },
        nearTimezoneHours: 2,
        noteMaxLength: 300,
        requestExpiryDays: 7,
      },
      allowance: { limit: 5, used: 0, resetsAt: '2026-12-14T00:00:00.000Z' },
      counts: { partners: 0, received: 0 },
    };
    serve(200, { data: { ...overview, viewer: { hasTimezone: false, hasSchedule: true } } });
    expect((await createHttpPartnersApi(BASE).overview()).viewer).toEqual({
      hasTimezone: false,
      hasSchedule: true,
    });
    serve(200, { data: overview });
    const older = await createHttpPartnersApi(BASE).overview();
    expect(older.viewer).toEqual({ hasTimezone: true, hasSchedule: true });
    // An older API's Discover defaults are dropped: Discover always starts with no filters.
    expect(older.rules).not.toHaveProperty('discoverDefaults');
    // The retired education levels are ignored: Discover has no level filter.
    expect(older.options).not.toHaveProperty('educationLevels');
  });

  it('drops the retired profession factor from an older API’s profile', async () => {
    const profile = {
      ...CARD,
      specialty: '',
      educationLevel: null,
      languages: ['English'],
      memberSince: '2026-01-10T00:00:00.000Z',
      exam: { id: 'final-frca', name: 'Final FRCA', date: 'Sep 2027' },
      about: null,
      subjects: [],
      weakAreas: [],
      factors: [
        { key: 'exam', score: 100, detail: 'Same exam and month: Final FRCA, Sep 2027' },
        { key: 'profession', score: 100, detail: 'Same profession' },
        { key: 'timezone', score: 100, detail: 'Same timezone (GMT+0)' },
      ],
      examDays: [],
      attendance: null,
      replyTime: null,
      connectedSince: null,
      sessionsTogether: 0,
      requestId: null,
    };
    serve(200, { data: profile });
    const read = await createHttpPartnersApi(BASE).profile(CARD.id);
    expect(read.factors.map((factor) => factor.key)).toEqual(['exam', 'timezone']);
  });

  it('reads related exams on a profile, and none marked from an older API', async () => {
    const profile = {
      ...CARD,
      matchKind: 'category',
      theirExamId: 'primary-frca',
      theirExamName: 'Primary FRCA',
      categoryName: 'Anaesthetics',
      specialty: '',
      educationLevel: null,
      languages: [],
      memberSince: '2026-01-10T00:00:00.000Z',
      exam: { id: 'primary-frca', name: 'Primary FRCA', date: null },
      exams: [
        { id: 'primary-frca', name: 'Primary FRCA', date: null, shared: false, related: true },
        { id: 'final-frca', name: 'Final FRCA', date: null, shared: true },
      ],
      about: null,
      subjects: [],
      weakAreas: [],
      factors: [],
      examDays: [],
      attendance: null,
      replyTime: null,
      connectedSince: null,
      sessionsTogether: 0,
      requestId: null,
    };
    serve(200, { data: profile });
    const read = await createHttpPartnersApi(BASE).profile(CARD.id);
    expect(read.exams.map((exam) => exam.related)).toEqual([true, false]);
    expect(read.theirExamName).toBe('Primary FRCA');

    const { theirExamId: _id, theirExamName: _name, matchKind: _kind, ...older } = profile;
    serve(200, { data: older });
    const olderRead = await createHttpPartnersApi(BASE).profile(CARD.id);
    expect(olderRead).toMatchObject({ matchKind: 'exact', theirExamId: 'primary-frca' });
  });

  it('sends a connection request as JSON', async () => {
    const fetch = serve(201, {
      data: {
        id: 'request-1',
        createdAt: '2026-12-12T10:00:00.000Z',
        expiresAt: '2026-12-19T10:00:00.000Z',
        candidate: PERSON,
      },
    });
    const sent = await createHttpPartnersApi(BASE).sendRequest({
      recipientId: PERSON.id,
      examId: 'final-frca',
      note: 'Hello',
    });
    expect(sent.id).toBe('request-1');
    const [url, init] = call(fetch);
    expect(url).toBe(`${BASE}/partners/requests`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      recipientId: PERSON.id,
      examId: 'final-frca',
      note: 'Hello',
    });
  });

  it('turns the weekly limit into its error code with the allowance', async () => {
    serve(429, {
      error: {
        code: 'REQUEST_LIMIT_REACHED',
        message: 'Weekly limit reached.',
        meta: { allowance: { limit: 5, used: 5, resetsAt: '2026-12-14T00:00:00.000Z' } },
      },
    });
    const error = await createHttpPartnersApi(BASE)
      .sendRequest({ recipientId: PERSON.id, examId: 'final-frca' })
      .catch((caught: unknown) => caught);
    expect(isApiError(error) && error.code).toBe('REQUEST_LIMIT_REACHED');
    expect(isApiError(error) && error.meta).toHaveProperty('allowance');
  });

  it('accepts, declines and withdraws on the request’s own routes', async () => {
    const fetch = serve(204, undefined);
    const api = createHttpPartnersApi(BASE);
    await api.declineRequest('request-1');
    await api.withdrawRequest('request-2');
    expect(call(fetch, 0)[0]).toBe(`${BASE}/partners/requests/request-1/decline`);
    expect(call(fetch, 0)[1].method).toBe('POST');
    expect(call(fetch, 1)[0]).toBe(`${BASE}/partners/requests/request-2`);
    expect(call(fetch, 1)[1].method).toBe('DELETE');
  });

  it('reads blocked people and accepts upper-case sources', async () => {
    serve(200, {
      data: {
        items: [
          {
            userId: PERSON.id,
            name: PERSON.name,
            initials: 'IN',
            photoUrl: null,
            blockedAt: '2026-12-01T10:00:00.000Z',
            source: 'MESSAGES',
          },
        ],
      },
    });
    const blocks = await createHttpPartnersApi(BASE).listBlocks();
    expect(blocks[0]?.source).toBe('messages');
  });

  it('sends a report with its reason and whether to block too', async () => {
    const fetch = serve(204, undefined);
    await createHttpPartnersApi(BASE).report({
      userId: PERSON.id,
      reason: 'no-show',
      alsoBlock: true,
    });
    const [url, init] = call(fetch);
    expect(url).toBe(`${BASE}/partners/reports`);
    expect(JSON.parse(String(init.body))).toEqual({
      userId: PERSON.id,
      reason: 'no-show',
      alsoBlock: true,
    });
  });

  it('refuses a response that doesn’t match the contract', async () => {
    serve(200, { data: { total: 'many', items: [] } });
    const error = await createHttpPartnersApi(BASE)
      .discover(QUERY)
      .catch((caught: unknown) => caught);
    expect(isApiError(error) && error.code).toBe('INVALID_RESPONSE');
  });
});

describe('without an API URL', () => {
  it('says Find partners is unavailable', async () => {
    const error = await createUnavailablePartnersApi()
      .overview()
      .catch((caught: unknown) => caught);
    expect(isApiError(error) && error.code).toBe('PARTNERS_UNAVAILABLE');
  });
});
