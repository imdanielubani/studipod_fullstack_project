import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as OnboardingApiModule from '@/features/onboarding/api';
import type { OnboardingApi, OnboardingProgress } from '@/features/onboarding/api';
import { LocationSettings } from '@/features/settings/components/sections/location-settings';
import { ProfileSettings } from '@/features/settings/components/sections/profile-settings';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: (content: unknown) => notifySuccess(content), dismiss: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/settings/profile',
}));

const api = {} as { [K in keyof OnboardingApi]: ReturnType<typeof vi.fn> };
vi.mock('@/features/onboarding/api', async (importOriginal) => {
  const actual = await importOriginal<typeof OnboardingApiModule>();
  return { ...actual, loadOnboardingApi: () => Promise.resolve(api) };
});

const PROGRESS: OnboardingProgress = {
  currentStep: 'visibility',
  completedSteps: ['welcome', 'location', 'profession', 'exam', 'study-style'],
  summaries: { exam: 'Final FRCA · Sep 2027', profession: 'Medical doctor · Postgraduate' },
  completion: 90,
  isFinished: true,
  hasPhoto: false,
  photoUrl: null,
  answers: {
    location: {
      countries: ['GB'],
      homeCountry: 'GB',
      regionId: 'london',
      timezone: 'Europe/London',
    },
    profession: { professionId: 'medical-doctor', educationLevelId: 'postgraduate' },
    exam: { exams: [{ examId: 'gb-final-frca', month: '2027-09' }] },
    'study-style': { languages: ['en'], sessionMinutes: 60, partnerLevel: 'similar' },
  },
};

const REGIONS = {
  GB: {
    kind: 'region' as const,
    regions: [
      { id: 'london', name: 'London', timezones: [{ id: 'Europe/London', name: 'UK time' }] },
      { id: 'scotland', name: 'Scotland', timezones: [{ id: 'Europe/London', name: 'UK time' }] },
    ],
  },
  US: {
    kind: 'state' as const,
    regions: [
      {
        id: 'florida',
        name: 'Florida',
        timezones: [
          { id: 'America/New_York', name: 'Eastern time' },
          { id: 'America/Chicago', name: 'Central time (Panhandle)' },
        ],
      },
    ],
  },
};

function resetApi(progress: OnboardingProgress = PROGRESS) {
  let current = structuredClone(progress);
  Object.assign(api, {
    getProgress: vi.fn(() => Promise.resolve(current)),
    saveStep: vi.fn((step: string, answer: unknown) => {
      current = { ...current, answers: { ...current.answers, [step]: answer } };
      return Promise.resolve(current);
    }),
    listCountries: vi.fn(() =>
      Promise.resolve([
        { code: 'GB', name: 'United Kingdom', shortName: 'UK' },
        { code: 'US', name: 'United States', shortName: 'US' },
      ]),
    ),
    listRegions: vi.fn((code: 'GB' | 'US') => Promise.resolve(REGIONS[code])),
    listProfessionCategories: vi.fn(() =>
      Promise.resolve([
        { id: 'health', label: 'Health' },
        { id: 'tech', label: 'Tech' },
      ]),
    ),
    searchProfessions: vi.fn((_query: string, category?: string) =>
      Promise.resolve(
        category === 'tech'
          ? [{ id: 'software-engineer', label: 'Software engineer' }]
          : [{ id: 'medical-doctor', label: 'Medical doctor' }],
      ),
    ),
    getProfession: vi.fn(() =>
      Promise.resolve({ id: 'medical-doctor', label: 'Medical doctor', categoryId: 'health' }),
    ),
    listEducationLevels: vi.fn(() =>
      Promise.resolve([{ id: 'postgraduate', label: 'Postgraduate degree' }]),
    ),
    listLanguages: vi.fn(() =>
      Promise.resolve([
        { code: 'en', name: 'English' },
        { code: 'fr', name: 'French' },
      ]),
    ),
    uploadPhoto: vi.fn(() => {
      current = {
        ...current,
        hasPhoto: true,
        photoUrl: 'https://media.test/me.webp',
        completion: 100,
      };
      return Promise.resolve(current);
    }),
    removePhoto: vi.fn(() => {
      current = { ...current, hasPhoto: false, photoUrl: null, completion: 90 };
      return Promise.resolve(current);
    }),
  });
}

function renderLive(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return queryClient;
}

const lastToast = () =>
  notifySuccess.mock.calls.at(-1)?.[0] as { title: string; description?: string } | undefined;

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'true');
  useSettingsStore.getState().reset();
  notifySuccess.mockClear();
  resetApi();
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() }),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Location with an API', () => {
  it('shows the saved place and saves a new region with the same rules as onboarding', async () => {
    renderLive(<LocationSettings preview="default" />);
    expect(await screen.findByText('United Kingdom')).toBeTruthy();
    expect(await screen.findByText('London')).toBeTruthy();
    expect((screen.getByLabelText('Timezone') as HTMLInputElement).value).toContain(
      'Europe/London',
    );

    fireEvent.click(screen.getByRole('button', { name: /State or region/ }));
    fireEvent.click(await screen.findByRole('option', { name: /Scotland/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(api.saveStep).toHaveBeenCalledWith('location', {
        countries: ['GB'],
        homeCountry: 'GB',
        regionId: 'scotland',
        timezone: 'Europe/London',
      }),
    );
    await waitFor(() => expect(lastToast()?.title).toBe('Changes saved'));
  });

  it('offers the zones of a region with several, and keeps other countries', async () => {
    renderLive(<LocationSettings preview="default" />);
    fireEvent.click(await screen.findByRole('button', { name: /Country/ }));
    fireEvent.click(await screen.findByRole('option', { name: /United States/ }));
    // Florida is the only state here, so it is chosen; its first zone until another is picked.
    fireEvent.click(await screen.findByRole('button', { name: /Timezone/ }));
    fireEvent.click(await screen.findByRole('option', { name: /Central time/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(api.saveStep).toHaveBeenCalledWith('location', {
        countries: ['US', 'GB'],
        homeCountry: 'US',
        regionId: 'florida',
        timezone: 'America/Chicago',
      }),
    );
  });

  it('goes back and offers Try again when it cannot be saved', async () => {
    api.saveStep.mockRejectedValueOnce(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'offline' }),
    );
    const client = renderLive(<LocationSettings preview="default" />);
    await screen.findByText('London');
    fireEvent.click(screen.getByRole('button', { name: /State or region/ }));
    fireEvent.click(await screen.findByRole('option', { name: /Scotland/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('We couldn’t save your changes')).toBeTruthy();
    const cached = client.getQueryData<OnboardingProgress>(['onboarding', 'progress']);
    expect(cached?.answers.location?.regionId).toBe('london');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(api.saveStep).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText('We couldn’t save your changes')).toBeNull());
  });

  it('shows Try again when the saved place cannot load', async () => {
    const load = api.getProgress.getMockImplementation();
    api.getProgress.mockRejectedValue(new Error('offline'));
    renderLive(<LocationSettings preview="default" />);
    // One quiet retry first, as everywhere the answers load.
    expect(
      await screen.findByText('We couldn’t load your details', undefined, { timeout: 4000 }),
    ).toBeTruthy();
    api.getProgress.mockImplementation(load ?? (() => Promise.resolve(PROGRESS)));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('United Kingdom')).toBeTruthy();
  });
});

describe('Profile with an API', () => {
  it('loads the saved answers instead of the sample', async () => {
    renderLive(<ProfileSettings preview="default" />);
    expect(await screen.findByText('Medical doctor')).toBeTruthy();
    expect(screen.getByText('Health')).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'Exam: Final FRCA · Sep 2027. Opens My examinations' })
        .getAttribute('href'),
    ).toBe('/my-exams');
    expect(screen.getByText('Your profile is 90% complete')).toBeTruthy();
    expect(screen.queryByText(/Medical doctor in London/)).toBeNull();
  });

  it('saves About you with the profession, and session length with the study style', async () => {
    renderLive(<ProfileSettings preview="default" />);
    const about = await screen.findByLabelText('Bio (optional)');
    fireEvent.change(about, { target: { value: '  Happy to be the examiner.  ' } });
    fireEvent.click(screen.getByRole('radio', { name: '45 min' }));
    fireEvent.click(screen.getByRole('button', { name: /^Partner level/ }));
    fireEvent.click(screen.getByRole('option', { name: 'Anyone preparing for my exam' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(api.saveStep).toHaveBeenCalledTimes(2));
    expect(api.saveStep).toHaveBeenCalledWith('profession', {
      professionId: 'medical-doctor',
      educationLevelId: 'postgraduate',
      about: 'Happy to be the examiner.',
    });
    expect(api.saveStep).toHaveBeenCalledWith('study-style', {
      languages: ['en'],
      sessionMinutes: 45,
      partnerLevel: 'any',
    });
    await waitFor(() => expect(lastToast()?.title).toBe('Changes saved'));
  });

  it('refuses HTML in About you before sending anything', async () => {
    renderLive(<ProfileSettings preview="default" />);
    fireEvent.change(await screen.findByLabelText('Bio (optional)'), {
      target: { value: '<script>x</script>' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Use plain text, without HTML tags or codes.')).toBeTruthy();
    expect(api.saveStep).not.toHaveBeenCalled();
  });

  it('keeps the edits and offers Try again when saving fails', async () => {
    api.saveStep.mockRejectedValueOnce(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'offline' }),
    );
    renderLive(<ProfileSettings preview="default" />);
    const about = await screen.findByLabelText('Bio (optional)');
    fireEvent.change(about, { target: { value: 'Kept' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('We couldn’t save your changes')).toBeTruthy();
    expect((about as HTMLTextAreaElement).value).toBe('Kept');
  });

  it('uploads and removes the photo, refreshing completion', async () => {
    const client = renderLive(<ProfileSettings preview="default" />);
    await screen.findByText('Medical doctor');
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([new Uint8Array(8)], 'me.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(api.uploadPhoto).toHaveBeenCalledWith(file));
    await waitFor(() =>
      expect(lastToast()).toMatchObject({
        title: 'Photo added',
        description: 'Partners see it now. Your profile is 100% complete.',
      }),
    );
    expect(screen.queryByText('Your profile is 90% complete')).toBeNull();
    expect(client.getQueryData<OnboardingProgress>(['onboarding', 'progress'])?.photoUrl).toBe(
      'https://media.test/me.webp',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(api.removePhoto).toHaveBeenCalled());
    await waitFor(() => expect(lastToast()?.title).toBe('Photo removed'));
    expect(await screen.findByText('Your profile is 90% complete')).toBeTruthy();
  });

  it('puts the photo back when removing it fails', async () => {
    resetApi({ ...PROGRESS, hasPhoto: true, photoUrl: 'https://media.test/me.webp' });
    api.removePhoto.mockRejectedValueOnce(new Error('offline'));
    renderLive(<ProfileSettings preview="default" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    expect(
      await screen.findByText(
        'We couldn’t remove your photo. Check your connection and try again.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Your photo' })).toBeTruthy();
  });

  it('refuses files that are not JPG or PNG without uploading', async () => {
    renderLive(<ProfileSettings preview="default" />);
    await screen.findByText('Medical doctor');
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'me.gif', { type: 'image/gif' })] },
    });
    expect(await screen.findByText('Choose a JPG or PNG image.')).toBeTruthy();
    expect(api.uploadPhoto).not.toHaveBeenCalled();
  });
});
