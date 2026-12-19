import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { QuietHoursCard } from '@/features/notifications/components/quiet-hours-card';
import type * as OnboardingApiModule from '@/features/onboarding/api';
import type { OnboardingApi, OnboardingProgress } from '@/features/onboarding/api';
import { LanguageSettings } from '@/features/settings/components/sections/language-settings';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { messages } from '@/i18n/messages';

vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), error: vi.fn(), dismiss: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/settings/language',
}));

const api = { getProgress: vi.fn<OnboardingApi['getProgress']>() };
vi.mock('@/features/onboarding/api', async (importOriginal) => {
  const actual = await importOriginal<typeof OnboardingApiModule>();
  return { ...actual, loadOnboardingApi: () => Promise.resolve(api) };
});

const LAGOS: OnboardingProgress = {
  currentStep: 'visibility',
  completedSteps: ['welcome', 'location'],
  summaries: { location: 'Nigeria · Lagos' },
  completion: 40,
  isFinished: false,
  hasPhoto: false,
  photoUrl: null,
  answers: {
    location: {
      countries: ['NG'],
      homeCountry: 'NG',
      regionId: 'lagos',
      timezone: 'Africa/Lagos',
    },
  },
};

function renderBoth(ui: ReactNode = null) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        <QuietHoursCard quietHours={{ start: '22:00', end: '07:00' }} onChange={() => undefined} />
        <LanguageSettings />
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const quietLine = (zone: string) => new RegExp(`Times in ${zone.replace('/', '\\/')} \\(from`);
const languageLine = (zone: string) => `Timezone: ${zone} (automatic from your state or region).`;

/** Pretends the device is set to `zone`. */
function stubDeviceZone(zone: string) {
  const original = Intl.DateTimeFormat.prototype.resolvedOptions;
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (
    this: Intl.DateTimeFormat,
  ) {
    return { ...original.call(this), timeZone: zone };
  });
}

beforeEach(() => {
  useSettingsStore.getState().reset();
  api.getProgress.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('timezone in Quiet hours and Language & region', () => {
  describe('with an API', () => {
    beforeEach(() => vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'true'));

    it('shows the timezone of the saved region, not the sample London', async () => {
      api.getProgress.mockResolvedValue(LAGOS);
      renderBoth();

      expect(await screen.findByText(quietLine('Africa/Lagos'))).toBeTruthy();
      expect(await screen.findByText(languageLine('Africa/Lagos'))).toBeTruthy();
      expect(screen.queryByText(/Europe\/London/)).toBeNull();
    });

    it("uses the device's timezone when no region is saved", async () => {
      stubDeviceZone('Asia/Tokyo');
      api.getProgress.mockResolvedValue({ ...LAGOS, answers: {} });
      renderBoth();

      expect(await screen.findByText(quietLine('Asia/Tokyo'))).toBeTruthy();
      expect(screen.getByText(languageLine('Asia/Tokyo'))).toBeTruthy();
      expect(api.getProgress).toHaveBeenCalled();
      expect(screen.queryByText(/Europe\/London/)).toBeNull();
    });

    it("uses the device's timezone while the saved region loads", () => {
      stubDeviceZone('America/New_York');
      api.getProgress.mockReturnValue(new Promise(() => undefined));
      renderBoth();

      expect(screen.getByText(quietLine('America/New_York'))).toBeTruthy();
      expect(screen.getByText(languageLine('America/New_York'))).toBeTruthy();
    });
  });

  describe('with the built-in sample', () => {
    beforeEach(() => {
      vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', '');
      vi.stubEnv('NEXT_PUBLIC_API_URL', '');
    });

    it("keeps the sample region's timezone and asks no API", () => {
      stubDeviceZone('Asia/Tokyo');
      renderBoth();

      expect(screen.getByText(quietLine('Europe/London'))).toBeTruthy();
      expect(screen.getByText(languageLine('Europe/London'))).toBeTruthy();
      expect(api.getProgress).not.toHaveBeenCalled();
    });

    it('follows a region changed in the sample', () => {
      useSettingsStore.getState().update('location', { countryCode: 'US', regionId: 'new-york' });
      renderBoth();

      expect(screen.getByText(languageLine('America/New_York'))).toBeTruthy();
    });
  });
});
