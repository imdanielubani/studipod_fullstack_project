import { describe, expect, it } from 'vitest';

import { DEFAULT_SETTINGS, createMockMatchingApi } from './mock-matching-api';

const api = () => createMockMatchingApi({ latencyMs: 0 });

describe('mock matching API', () => {
  it('saves valid rules and records who changed them', async () => {
    const matching = api();
    const saved = await matching.saveSettings({ ...DEFAULT_SETTINGS, weeklyRequestLimit: 8 });
    expect(saved.settings.weeklyRequestLimit).toBe(8);
    expect(saved.updatedBy?.name).toBe('Daniel Ubani');
    expect((await matching.getSettings()).settings.weeklyRequestLimit).toBe(8);
  });

  it('refuses rules that break the backend checks', async () => {
    await expect(
      api().saveSettings({
        ...DEFAULT_SETTINGS,
        weights: { ...DEFAULT_SETTINGS.weights, exam: 50 },
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
      fieldErrors: [{ field: 'weights', issue: 'sum' }],
    });
  });

  it('scores a pair and explains why one is hidden', async () => {
    const result = await api().check({ firstUserId: 'usr_sarah', secondUserId: 'usr_grace' });
    expect(result.sharedExams).toEqual([{ id: 'final-frca', name: 'Final FRCA' }]);
    expect(result.percent).toBeGreaterThan(0);
    expect(result.factors.map((factor) => factor.key)).toEqual([
      'exam',
      'availability',
      'subjects',
      'weakAreas',
      'timezone',
    ]);
    expect(result.firstSeesSecond).toEqual({
      visible: false,
      reasons: ['Grace chose invite only'],
    });
    expect(result.secondSeesFirst.visible).toBe(true);
  });

  it('previews unsaved weights without saving them', async () => {
    const matching = api();
    const draft = {
      ...DEFAULT_SETTINGS,
      weights: {
        exam: 100,
        availability: 0,
        subjects: 0,
        weakAreas: 0,
        timezone: 0,
      },
    };
    const result = await matching.check({
      firstUserId: 'usr_sarah',
      secondUserId: 'usr_chidi',
      settings: draft,
    });
    expect(result.percent).toBe(99);
    expect((await matching.getSettings()).settings).toEqual(DEFAULT_SETTINGS);
  });

  it('filters, pages and exports the requests log without notes', async () => {
    const matching = api();
    const page = await matching.listRequests({
      status: 'accepted',
      examId: null,
      search: '',
      page: 1,
    });
    expect(page.items.every((row) => row.status === 'accepted')).toBe(true);
    expect(page.items.length).toBeLessThanOrEqual(10);
    const csv = await matching.exportRequests({ status: 'accepted', examId: null, search: '' });
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('Sender,Recipient,Exam,Match,Status,Sent,Answered,Expires,Has note');
    expect(lines).toHaveLength(page.total + 1);
  });

  it('finds candidates by name', async () => {
    const options = await api().searchCandidates('okafor');
    expect(options.map((option) => option.name)).toEqual(['Sarah Okafor']);
  });
});
