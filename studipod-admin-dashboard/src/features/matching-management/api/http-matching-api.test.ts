import { describe, expect, it, vi } from 'vitest';

import type { HttpClient } from '@/services/http/http-client';

import { checkResultSchema, settingsSchema } from './contract';
import { createHttpMatchingApi } from './http-matching-api';
import { DEFAULT_SETTINGS } from '@tests/fixtures/matching-management/mock-matching-api';

const PERSON = {
  id: 'a',
  name: 'Sarah Okafor',
  email: 's•••@g•••.com',
  status: 'active',
  exams: [],
  visibility: null,
  onboardingFinished: true,
};

function setup() {
  const request = vi.fn();
  const requestText = vi.fn();
  const api = createHttpMatchingApi({ request, requestText } as unknown as HttpClient);
  return { api, request, requestText };
}

describe('createHttpMatchingApi', () => {
  it('reads and saves the rules on the settings endpoint', async () => {
    const { api, request } = setup();
    request.mockResolvedValue({});
    await api.getSettings();
    await api.saveSettings(DEFAULT_SETTINGS);
    expect(request.mock.calls[0]?.[0]).toBe('admin/matching/settings');
    expect(request.mock.calls[1]?.[0]).toBe('admin/matching/settings');
    expect(request.mock.calls[1]?.[1]).toMatchObject({
      method: 'PUT',
      authenticated: true,
      body: DEFAULT_SETTINGS,
    });
  });

  it('drops the removed Discover defaults if an older API still sends them', () => {
    const parsed = settingsSchema.parse({
      ...DEFAULT_SETTINGS,
      discoverDefaults: { matchSchedule: true, timezone: 'near', onlyMyCountry: true },
    });
    expect(parsed).toEqual(DEFAULT_SETTINGS);
    expect(parsed).not.toHaveProperty('discoverDefaults');
  });

  it('drops a profession weight an older API still sends, and the old profession factor', () => {
    const parsed = settingsSchema.parse({
      ...DEFAULT_SETTINGS,
      weights: { ...DEFAULT_SETTINGS.weights, profession: 10 },
    });
    expect(parsed.weights).toEqual(DEFAULT_SETTINGS.weights);
    expect(parsed.weights).not.toHaveProperty('profession');
    const check = checkResultSchema.parse({
      first: PERSON,
      second: PERSON,
      sharedExams: [],
      examId: null,
      percent: 0,
      rating: 'fair',
      factors: [
        { key: 'exam', weight: 25, score: 70, contribution: 17.5, detail: 'Same exam: Final FRCA' },
        { key: 'profession', weight: 10, score: 100, contribution: 10, detail: 'Same profession' },
      ],
      firstSeesSecond: { visible: true, reasons: [] },
      secondSeesFirst: { visible: true, reasons: [] },
    });
    expect(check.factors.map((factor) => factor.key)).toEqual(['exam']);
  });

  it('reads a category match: the second person’s exam, related pairs and exam categories', () => {
    const check = checkResultSchema.parse({
      first: {
        ...PERSON,
        exams: [{ id: 'final-frca', name: 'Final FRCA', category: 'Anaesthetics' }],
      },
      second: {
        ...PERSON,
        id: 'b',
        exams: [
          { id: 'primary-frca', name: 'Primary FRCA', category: 'Anaesthetics' },
          { id: 'ielts-academic', name: 'IELTS Academic', category: null },
        ],
      },
      sharedExams: [],
      examId: 'final-frca',
      secondExamId: 'primary-frca',
      matchKind: 'CATEGORY',
      relatedExams: [
        {
          first: { id: 'final-frca', name: 'Final FRCA' },
          second: { id: 'primary-frca', name: 'Primary FRCA' },
          category: 'Anaesthetics',
        },
      ],
      percent: 52,
      rating: 'fair',
      factors: [
        {
          key: 'exam',
          weight: 25,
          score: 35,
          contribution: 8.75,
          detail: 'Related exam: Primary FRCA (Anaesthetics)',
        },
      ],
      firstSeesSecond: { visible: true, reasons: [] },
      secondSeesFirst: {
        visible: false,
        reasons: ['Only shown to their own exam (related exam, not shared)'],
      },
    });
    expect(check.matchKind).toBe('category');
    expect(check.examId).toBe('final-frca');
    expect(check.secondExamId).toBe('primary-frca');
    expect(check.relatedExams).toHaveLength(1);
    expect(check.second.exams.map((exam) => exam.category)).toEqual(['Anaesthetics', null]);
  });

  it('reads an older check result without match kind as an exact match on the shared exam', () => {
    const base = {
      first: { ...PERSON, exams: [{ id: 'final-frca', name: 'Final FRCA' }] },
      second: PERSON,
      percent: 0,
      rating: 'fair',
      factors: [],
      firstSeesSecond: { visible: true, reasons: [] },
      secondSeesFirst: { visible: true, reasons: [] },
    };
    const exact = checkResultSchema.parse({
      ...base,
      sharedExams: [{ id: 'final-frca', name: 'Final FRCA' }],
      examId: 'final-frca',
    });
    expect(exact).toMatchObject({
      matchKind: 'exact',
      secondExamId: 'final-frca',
      relatedExams: [],
      // No primaryFor or sharedCount yet: nobody's primary, and the list's length.
      sharedExams: [{ id: 'final-frca', name: 'Final FRCA', primaryFor: [] }],
      sharedCount: 1,
    });
    expect(exact.first.exams[0]?.category).toBeNull();

    const none = checkResultSchema.parse({ ...base, sharedExams: [], examId: null });
    expect(none).toMatchObject({
      matchKind: null,
      secondExamId: null,
      relatedExams: [],
      sharedCount: 0,
    });

    const current = checkResultSchema.parse({
      ...base,
      sharedExams: [
        { id: 'final-frca', name: 'Final FRCA', primaryFor: ['first'] },
        { id: 'primary-frca', name: 'Primary FRCA', primaryFor: ['second'] },
      ],
      sharedCount: 2,
      examId: 'final-frca',
    });
    expect(current.sharedExams.map((exam) => exam.primaryFor)).toEqual([['first'], ['second']]);
    expect(current.sharedCount).toBe(2);
  });

  it('never sends a profession weight, even if a draft still holds one', async () => {
    const { api, request } = setup();
    request.mockResolvedValue({});
    const legacy = {
      ...DEFAULT_SETTINGS,
      weights: { ...DEFAULT_SETTINGS.weights, profession: 10 },
    } as typeof DEFAULT_SETTINGS;
    await api.saveSettings(legacy);
    await api.check({ firstUserId: 'a', secondUserId: 'b', settings: legacy });
    for (const call of request.mock.calls) {
      const body = (call[1] as { body: { weights?: object; settings?: { weights: object } } }).body;
      expect(body.weights ?? body.settings?.weights).not.toHaveProperty('profession');
    }
  });

  it('sends the draft rules with a check', async () => {
    const { api, request } = setup();
    request.mockResolvedValue({});
    await api.check({ firstUserId: 'a', secondUserId: 'b', settings: DEFAULT_SETTINGS });
    expect(request).toHaveBeenCalledWith(
      'admin/matching/check',
      expect.objectContaining({
        method: 'POST',
        body: { firstUserId: 'a', secondUserId: 'b', settings: DEFAULT_SETTINGS },
      }),
    );
  });

  it('builds the activity, log and export addresses', async () => {
    const { api, request, requestText } = setup();
    request.mockResolvedValue({});
    requestText.mockResolvedValue('csv');
    await api.getActivity({ period: '7d' });
    await api.getActivity({ period: 'custom', from: '2026-11-01', to: '2026-11-30' });
    await api.listRequests({ status: 'pending', examId: 'final-frca', search: ' Sarah ', page: 2 });
    await expect(api.exportRequests({ status: null, examId: null, search: 'Chidi' })).resolves.toBe(
      'csv',
    );
    expect(request.mock.calls[0]?.[0]).toBe('admin/matching/activity?period=7d');
    expect(request.mock.calls[1]?.[0]).toBe(
      'admin/matching/activity?period=custom&from=2026-11-01&to=2026-11-30',
    );
    expect(request.mock.calls[2]?.[0]).toBe(
      'admin/matching/requests?status=pending&examId=final-frca&q=Sarah&page=2&pageSize=10',
    );
    expect(requestText).toHaveBeenCalledWith('admin/matching/requests/export?q=Chidi', {
      authenticated: true,
    });
  });

  it('reads a user’s matching and searches candidates through the users list', async () => {
    const { api, request } = setup();
    request.mockResolvedValueOnce({});
    await api.getUserMatching('usr 1');
    expect(request.mock.calls[0]?.[0]).toBe('admin/users/usr%201/matching');

    request.mockResolvedValueOnce({
      items: [
        {
          id: 'u1',
          reference: 'usr_1',
          name: 'Sarah Okafor',
          initials: 'SO',
          photoUrl: 'https://media.studipod.com/users/u1/photo.webp',
          maskedEmail: 's•••@o•••.com',
          profession: 'Medical doctor',
          educationLevel: null,
          country: { code: 'GB', name: 'United Kingdom' },
          plan: 'free',
          status: 'active',
          lastActiveAt: null,
          isOnline: false,
        },
      ],
    });
    const options = await api.searchCandidates('sarah');
    expect(request.mock.calls[1]?.[0]).toBe('admin/users?search=sarah');
    expect(options).toEqual([
      {
        id: 'u1',
        name: 'Sarah Okafor',
        initials: 'SO',
        photoUrl: 'https://media.studipod.com/users/u1/photo.webp',
        maskedEmail: 's•••@o•••.com',
        profession: 'Medical doctor',
        country: 'United Kingdom',
      },
    ]);
  });
});
