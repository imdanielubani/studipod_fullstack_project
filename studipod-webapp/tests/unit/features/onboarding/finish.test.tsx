import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as toast from '@/components/ui/toast';
import {
  ONBOARDING_ERROR_CODES,
  loadOnboardingApi,
  type OnboardingApi,
  type OnboardingProgress,
  type PartnerMatch,
} from '@/features/onboarding/api';
import { AllSetView } from '@/features/onboarding/components/finish/all-set-view';
import { FindingPartnersView } from '@/features/onboarding/components/finish/finding-partners-view';
import { finishKeys, initialsOf } from '@/features/onboarding/components/finish/finish-data';
import { PHOTO_MAX_BYTES, checkPhoto } from '@/features/onboarding/components/finish/photo-dialog';
import { onboardingKeys } from '@/features/onboarding/hooks/use-onboarding';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

vi.mock('@/features/onboarding/api', async (importOriginal) => {
  const { createMockOnboardingApi } =
    await import('../../../support/mocks/onboarding/mock-onboarding-api');
  const api = createMockOnboardingApi();
  return {
    ...(await importOriginal<Record<string, unknown>>()),
    loadOnboardingApi: () => Promise.resolve(api),
  };
});

const replace = vi.fn();
const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push }),
  usePathname: () => '/onboarding/all-set',
}));

const PROGRESS: OnboardingProgress = {
  currentStep: 'visibility',
  completedSteps: [],
  summaries: {},
  completion: 90,
  answers: {
    location: {
      countries: ['GB'],
      homeCountry: 'GB',
      regionId: 'london',
      timezone: 'Europe/London',
    },
    exam: { exams: [{ examId: 'gb-final-frca', month: '2027-09' }] },
  },
  isFinished: true,
  hasPhoto: false,
};

const MATCHES: readonly PartnerMatch[] = [
  {
    id: 'p1',
    displayName: 'Chidi Okafor',
    profession: 'Medical doctor',
    city: 'Leeds',
    availability: 'free Tue & Thu evenings',
    matchPercent: 94,
    photoUrl: null,
    matchKind: 'exact',
    examName: 'Final FRCA',
    categoryName: null,
    sharedExams: [{ id: 'gb-final-frca', name: 'Final FRCA', primary: true }],
  },
  {
    id: 'p2',
    displayName: 'Sarah Kelly',
    profession: 'Medical doctor',
    city: 'Manchester',
    availability: 'free Mon evenings',
    matchPercent: 91,
    photoUrl: null,
    matchKind: 'exact',
    examName: 'Final FRCA',
    categoryName: null,
    sharedExams: [
      { id: 'gb-final-frca', name: 'Final FRCA', primary: true },
      { id: 'gb-primary-frca', name: 'Primary FRCA', primary: false },
      { id: 'gb-fficm-final', name: 'FFICM Final', primary: false },
    ],
  },
  {
    id: 'p3',
    displayName: 'Rahul Patel',
    profession: 'Medical doctor',
    city: 'Edinburgh',
    availability: 'free Sat mornings',
    matchPercent: 88,
    photoUrl: null,
    matchKind: 'exact',
    examName: 'Final FRCA',
    categoryName: null,
    sharedExams: [],
  },
];

let api: OnboardingApi;
let queryClient: QueryClient;

function renderView(ui: ReactNode) {
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

function photoFile(name: string, type: string, size = 1024): File {
  const file = new File([new Uint8Array(8)], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

beforeEach(async () => {
  replace.mockClear();
  push.mockClear();
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(onboardingKeys.progress, PROGRESS);
  useSessionStore.setState({
    session: { candidate: { firstName: 'Daniel' } } as never,
  });
  api = await loadOnboardingApi();
  vi.spyOn(api, 'listExams').mockResolvedValue([
    { id: 'gb-final-frca', name: 'Final FRCA', country: 'GB' },
  ]);
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.unstubAllEnvs();
  useSessionStore.setState({ session: null });
});

describe('FindingPartnersView', () => {
  it('ticks the checklist over, stores the result and moves on to All set', async () => {
    const finished = { ...PROGRESS, completion: 90 };
    const finish = vi.spyOn(api, 'finish').mockResolvedValue({
      progress: finished,
      matches: MATCHES,
    });
    renderView(<FindingPartnersView />);

    expect(screen.getByRole('heading', { name: 'Finding your study partners…' })).toBeTruthy();
    expect(await screen.findByText('Matching Final FRCA candidates')).toBeTruthy();
    expect(screen.getByText('Comparing timezones and exam dates')).toBeTruthy();
    expect(screen.getByText('Ranking by subjects, weak areas and exam dates')).toBeTruthy();
    expect(screen.getByText('This usually takes a few seconds.')).toBeTruthy();
    // The first line is in progress before anything is ticked.
    expect(screen.getByText('(in progress)')).toBeTruthy();

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/onboarding/all-set'), {
      timeout: 4_000,
    });
    expect(screen.getAllByText('(done)')).toHaveLength(3);
    expect(finish).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(finishKeys.matches)).toEqual(MATCHES);
    expect(queryClient.getQueryData(onboardingKeys.progress)).toEqual(finished);
  });

  it('shows an alert with Try again when finishing fails', async () => {
    const finish = vi
      .spyOn(api, 'finish')
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' }))
      .mockResolvedValueOnce({ progress: PROGRESS, matches: [] });
    renderView(<FindingPartnersView />);

    expect(await screen.findByText('We couldn’t find your study partners')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(finish).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Comparing timezones and exam dates')).toBeTruthy();
  });
});

describe('AllSetView', () => {
  it('shows the ring, the matches and the add-photo link', async () => {
    queryClient.setQueryData(finishKeys.matches, MATCHES);
    const finish = vi.spyOn(api, 'finish');
    renderView(<AllSetView />);

    expect(await screen.findByRole('heading', { name: 'You’re all set, Daniel' })).toBeTruthy();
    expect(
      screen.getByText('3 candidates preparing for Final FRCA match you right now.'),
    ).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Profile 90% complete' })).toBeTruthy();

    const rows = within(screen.getByRole('list', { name: 'Your matches' })).getAllByRole(
      'listitem',
    );
    expect(rows).toHaveLength(3);
    expect(within(rows[0]!).getByText('Chidi Okafor')).toBeTruthy();
    expect(
      within(rows[0]!).getByText('Medical doctor · Leeds · free Tue & Thu evenings'),
    ).toBeTruthy();
    expect(within(rows[0]!).getByText('94% match')).toBeTruthy();
    expect(within(rows[0]!).getByText('CO')).toBeTruthy();

    expect(screen.getByRole('button', { name: 'Add a profile photo to reach 100%' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See my matches' }).getAttribute('href')).toBe('/home');
    expect(finish).not.toHaveBeenCalled();
  });

  it('names every exam a suggestion shares, two at most and then how many more', async () => {
    queryClient.setQueryData(finishKeys.matches, MATCHES);
    renderView(<AllSetView />);

    const rows = await screen.findAllByRole('listitem');
    expect(within(rows[0]!).getByText('Also preparing for Final FRCA')).toBeTruthy();
    expect(
      within(rows[1]!).getByText('Also preparing for Final FRCA, Primary FRCA and 1 more'),
    ).toBeTruthy();
  });

  it('names a related exam suggestion and says the list includes related exams', async () => {
    const related: PartnerMatch = {
      id: 'p4',
      displayName: 'Hannah Lewis',
      profession: 'Medical doctor',
      city: 'Bristol',
      availability: 'free early mornings',
      matchPercent: 76,
      photoUrl: null,
      matchKind: 'category',
      examName: 'Primary FRCA',
      categoryName: 'Anaesthetics',
      sharedExams: [],
    };
    queryClient.setQueryData(finishKeys.matches, [...MATCHES, related]);
    renderView(<AllSetView />);

    expect(
      await screen.findByText(
        '4 candidates preparing for Final FRCA or a related exam match you right now.',
      ),
    ).toBeTruthy();
    const rows = within(screen.getByRole('list', { name: 'Your matches' })).getAllByRole(
      'listitem',
    );
    expect(within(rows[3]!).getByText('Related exam: Primary FRCA (Anaesthetics)')).toBeTruthy();
    expect(within(rows[0]!).queryByText(/Related exam/)).toBeNull();
  });

  it('uses a title without a name when the first name is unknown', async () => {
    useSessionStore.setState({ session: null });
    queryClient.setQueryData(finishKeys.matches, MATCHES);
    renderView(<AllSetView />);

    expect(await screen.findByRole('heading', { name: 'You’re all set' })).toBeTruthy();
  });

  it('shows "No matches yet" when nobody matches', async () => {
    queryClient.setQueryData(finishKeys.matches, []);
    renderView(<AllSetView />);

    expect(
      await screen.findByRole('heading', { name: 'You’re all set, but no matches yet' }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'No one preparing for Final FRCA is free to study at times close to yours yet. We’ll notify you as soon as someone does.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Get matched sooner' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Change your study days' }).getAttribute('href')).toBe(
      '/onboarding/exam-days?from=setup',
    );
    expect(
      screen.getByRole('link', { name: 'Let everyone on StudiPod find you' }).getAttribute('href'),
    ).toBe('/onboarding/visibility?from=setup');
    expect(screen.queryByRole('link', { name: /study group/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Go to my dashboard' }).getAttribute('href')).toBe(
      '/home',
    );
    expect(screen.queryByRole('img', { name: /complete/ })).toBeNull();
  });

  it('asks for the matches again after a reload', async () => {
    const finish = vi
      .spyOn(api, 'finish')
      .mockResolvedValue({ progress: PROGRESS, matches: MATCHES.slice(0, 1) });
    renderView(<AllSetView />);

    expect(
      await screen.findByText('1 candidate preparing for Final FRCA matches you right now.'),
    ).toBeTruthy();
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it('shows an alert with Try again when the matches cannot load', async () => {
    vi.spyOn(api, 'finish').mockRejectedValue(
      new ApiError({ status: 500, code: 'SERVER_ERROR', message: 'x' }),
    );
    renderView(<AllSetView />);

    expect(await screen.findByText('We couldn’t load your matches')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('Profile photo', () => {
  async function openDialog() {
    queryClient.setQueryData(finishKeys.matches, MATCHES);
    renderView(<AllSetView />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Add a profile photo to reach 100%' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Add a profile photo' });
    const input = screen.getByTestId('photo-input');
    return { dialog, input };
  }

  it('refuses a photo over 5 MB and keeps Save photo disabled', async () => {
    const { dialog, input } = await openDialog();
    const save = within(dialog).getByRole('button', { name: 'Save photo' });
    expect(save).toHaveProperty('disabled', true);
    expect(within(dialog).getByText('JPG or PNG · up to 5 MB')).toBeTruthy();

    fireEvent.change(input, {
      target: { files: [photoFile('big.jpg', 'image/jpeg', PHOTO_MAX_BYTES + 1)] },
    });

    expect(within(dialog).getByText('That photo is too large')).toBeTruthy();
    expect(within(dialog).getByText('Choose a JPG or PNG under 5 MB.')).toBeTruthy();
    expect(save).toHaveProperty('disabled', true);
  });

  it('refuses a file that is not a JPG or PNG', async () => {
    const { dialog, input } = await openDialog();
    fireEvent.change(input, { target: { files: [photoFile('me.gif', 'image/gif')] } });

    expect(within(dialog).getByText('That file isn’t a JPG or PNG')).toBeTruthy();
  });

  it('accepts a dropped photo and shows its preview', async () => {
    const { dialog } = await openDialog();
    const zone = within(dialog).getByRole('button', { name: /Drag a photo here or browse/ });

    fireEvent.dragOver(zone);
    fireEvent.drop(zone, { dataTransfer: { files: [photoFile('me.png', 'image/png')] } });

    expect(within(dialog).getByRole('img', { name: 'Your chosen photo' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Save photo' })).toHaveProperty(
      'disabled',
      false,
    );
  });

  it('maps a server refusal to the same alert', async () => {
    vi.spyOn(api, 'uploadPhoto').mockRejectedValue(
      new ApiError({ status: 413, code: ONBOARDING_ERROR_CODES.photoTooLarge, message: 'x' }),
    );
    const { dialog, input } = await openDialog();
    fireEvent.change(input, { target: { files: [photoFile('me.png', 'image/png')] } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save photo' }));

    expect(await within(dialog).findByText('That photo is too large')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Save photo' })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('saves the photo, confirms it and shows the complete profile', async () => {
    const success = vi.spyOn(toast.notify, 'success').mockReturnValue('photo-added');
    const upload = vi
      .spyOn(api, 'uploadPhoto')
      .mockResolvedValue({ ...PROGRESS, completion: 100, hasPhoto: true });
    const { dialog, input } = await openDialog();
    const file = photoFile('me.jpg', 'image/jpeg');

    fireEvent.change(input, { target: { files: [file] } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save photo' }));
    });

    await waitFor(() => expect(upload).toHaveBeenCalledWith(file));
    expect(await screen.findByRole('heading', { name: 'Your profile is complete' })).toBeTruthy();
    expect(success).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Photo added',
        description: 'Your profile is now 100% complete.',
      }),
    );
    expect(screen.getByRole('img', { name: 'Profile 100% complete' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a profile photo to reach 100%' })).toBeNull();
    expect(
      (queryClient.getQueryData(onboardingKeys.progress) as OnboardingProgress).completion,
    ).toBe(100);
  });
});

describe('helpers', () => {
  it('builds initials from a display name', () => {
    expect(initialsOf('Chidi Okafor')).toBe('CO');
    expect(initialsOf('sarah')).toBe('S');
  });

  it('checks the photo type and size', () => {
    expect(checkPhoto(photoFile('a.png', 'image/png'))).toBeNull();
    expect(checkPhoto(photoFile('a.jpg', 'image/jpeg', PHOTO_MAX_BYTES))).toBeNull();
    expect(checkPhoto(photoFile('a.jpg', 'image/jpeg', PHOTO_MAX_BYTES + 1))).toBe('too-large');
    expect(checkPhoto(photoFile('a.webp', 'image/webp'))).toBe('wrong-type');
  });
});
