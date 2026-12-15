import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as OnboardingApiModule from '@/features/onboarding/api';
import { useShellData } from '@/features/app-shell/lib/shell-data';
import { useOwnPhoto } from '@/features/settings/hooks/use-own-profile';
import { useSessionStore } from '@/stores/session-store';

const getProgress = vi.fn();
vi.mock('@/features/onboarding/api', async (importOriginal) => {
  const actual = await importOriginal<typeof OnboardingApiModule>();
  return { ...actual, loadOnboardingApi: () => Promise.resolve({ getProgress }) };
});

const PROGRESS = {
  currentStep: 'visibility',
  completedSteps: [],
  summaries: {},
  completion: 100,
  answers: {},
  isFinished: true,
  hasPhoto: true,
  photoUrl: 'https://media.test/me.webp',
};

function wrapperWith(client: QueryClient) {
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }
  return Wrapper;
}

beforeEach(() => {
  getProgress.mockReset();
  getProgress.mockResolvedValue(PROGRESS);
  useSessionStore.setState({
    session: {
      accessToken: 't',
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
  vi.unstubAllEnvs();
});

describe('own photo', () => {
  it('loads the saved photo once and gives it to the shell', async () => {
    vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'true');
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useShellData(), { wrapper: wrapperWith(client) });
    await vi.waitFor(() => expect(result.current.user?.photoUrl).toBe(PROGRESS.photoUrl));
    expect(getProgress).toHaveBeenCalledTimes(1);

    // A removed photo shows as initials straight away.
    act(() => {
      client.setQueryData(['onboarding', 'progress'], {
        ...PROGRESS,
        hasPhoto: false,
        photoUrl: null,
        completion: 90,
      });
    });
    expect(result.current.user?.photoUrl).toBeNull();
  });

  it('uses the sample without an API, and nothing without a query client', () => {
    vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', '');
    vi.stubEnv('NEXT_PUBLIC_API_URL', '');
    expect(renderHook(() => useOwnPhoto()).result.current).toEqual({
      photoUrl: null,
      completion: 90,
    });
    expect(getProgress).not.toHaveBeenCalled();
  });
});
