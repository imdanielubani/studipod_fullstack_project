import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createHttpOnboardingApi } from '@/features/onboarding/api/http-onboarding-api';
import { createMockOnboardingApi } from '../../../support/mocks/onboarding/mock-onboarding-api';
import { useSessionStore } from '@/stores/session-store';

const BASE = 'http://api.test/api/v1';
const PROGRESS = {
  currentStep: 'visibility',
  completedSteps: ['welcome'],
  summaries: {},
  completion: 90,
  answers: {},
  isFinished: true,
  hasPhoto: false,
  photoUrl: null,
};

beforeEach(() => {
  useSessionStore.setState({
    session: {
      accessToken: 'current',
      accessTokenExpiresAt: '2099-01-01T00:00:00.000Z',
      candidate: {
        id: 'c1',
        email: 'amara.okafor@example.com',
        firstName: 'Amara',
        lastName: 'Okafor',
        emailVerified: true,
        onboardingCompleted: true,
        homeIntroSeen: true,
      },
    },
  } as never);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('http onboarding API: Settings profile', () => {
  it('removes the photo with DELETE and reads the photo link', async () => {
    const fetch = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ data: PROGRESS }), { status: 200 })),
    );
    vi.stubGlobal('fetch', fetch);
    await expect(createHttpOnboardingApi(BASE).removePhoto()).resolves.toMatchObject({
      hasPhoto: false,
      photoUrl: null,
    });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/onboarding/photo`);
    expect(init.method).toBe('DELETE');
  });

  it('accepts progress from servers that do not send the photo link yet', async () => {
    const { photoUrl: _left, ...older } = PROGRESS;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(JSON.stringify({ data: older }), { status: 200 }))),
    );
    await expect(createHttpOnboardingApi(BASE).getProgress()).resolves.toMatchObject({
      hasPhoto: false,
    });
  });
});

describe('mock onboarding API: Settings profile', () => {
  const PROFESSION = { professionId: 'medical-doctor', educationLevelId: 'postgraduate' };

  async function onboarded() {
    vi.useFakeTimers();
    const api = createMockOnboardingApi();
    const run = async <T>(promise: Promise<T>) => {
      await vi.runAllTimersAsync();
      return promise;
    };
    return { api, run };
  }

  it('keeps About you when the step leaves it out, and clears it with null', async () => {
    const { api, run } = await onboarded();
    let progress = await run(api.saveStep('profession', { ...PROFESSION, about: '  Hello  ' }));
    expect(progress.answers.profession).toEqual({ ...PROFESSION, about: 'Hello' });
    progress = await run(api.saveStep('profession', PROFESSION));
    expect(progress.answers.profession?.about).toBe('Hello');
    progress = await run(api.saveStep('profession', { ...PROFESSION, about: null }));
    expect(progress.answers.profession).toEqual(PROFESSION);
  });

  it('refuses HTML in About you', async () => {
    const { api } = await onboarded();
    const saving = api.saveStep('profession', { ...PROFESSION, about: '<b>x</b>' });
    const settled = saving.catch((error: unknown) => error);
    await vi.runAllTimersAsync();
    await expect(settled).resolves.toMatchObject({
      code: 'VALIDATION_FAILED',
      fieldErrors: [{ field: 'about', issue: 'plainText' }],
    });
  });

  it('saves and removes the photo, with its link and completion', async () => {
    const { api, run } = await onboarded();
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: () => 'blob:me', revokeObjectURL: vi.fn() }),
    );
    const file = new File([new Uint8Array(8)], 'me.png', { type: 'image/png' });
    const added = await run(api.uploadPhoto(file));
    expect(added).toMatchObject({ hasPhoto: true, photoUrl: 'blob:me', completion: 10 });
    const removed = await run(api.removePhoto());
    expect(removed).toMatchObject({ hasPhoto: false, photoUrl: null, completion: 0 });
  });
});
