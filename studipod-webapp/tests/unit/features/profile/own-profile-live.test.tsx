import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as FeedApiModule from '@/features/feed/api';
import type { ApiPerson, ApiProfile, FeedApi } from '@/features/feed/api';
import type * as OnboardingApiModule from '@/features/onboarding/api';
import type { OnboardingProgress } from '@/features/onboarding/api';
import { useFeedUi } from '@/features/feed/lib/feed-ui-store';
import { useStoryUi } from '@/features/feed/lib/story-ui-store';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { messages } from '@/i18n/messages';

// Your profile with the API: the Feed and the saved onboarding answers come from these fakes.
const feed = { profile: vi.fn(), personPosts: vi.fn(), saved: vi.fn() };
const onboarding = {
  getProgress: vi.fn(),
  getProfession: vi.fn(),
  listProfessionCategories: vi.fn(),
  listEducationLevels: vi.fn(),
  listLanguages: vi.fn(),
  listExams: vi.fn(),
};

vi.mock('@/features/feed/api', async (importOriginal) => {
  const actual = await importOriginal<typeof FeedApiModule>();
  return {
    ...actual,
    isFeedLive: () => true,
    feedSource: () => 'http',
    getFeedApi: () => feed as unknown as FeedApi,
  };
});

vi.mock('@/features/onboarding/api', async (importOriginal) => {
  const actual = await importOriginal<typeof OnboardingApiModule>();
  return { ...actual, loadOnboardingApi: async () => onboarding };
});

vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/profile',
}));

const { ProfilePage } = await import('@/features/profile/components/profile-page');
const { sittingOfMonth } = await import('@/features/profile/components/use-live-own-about');

const ME: ApiPerson = {
  id: 'u-me',
  fullName: 'Daniel Ubani',
  initials: 'DU',
  avatarUrl: null,
  profession: 'Medical doctor',
  exam: 'Final FRCA',
  relationship: 'you',
};

const PROFILE: ApiProfile = {
  person: ME,
  postCount: 0,
  followerCount: 4,
  followingCount: 3,
  hasUnseenReel: false,
  isMuted: false,
  isUnfollowed: false,
  followedBy: [],
  followedByCount: 0,
  joinedAt: '2026-10-04T09:00:00.000Z',
};

const PROGRESS: OnboardingProgress = {
  currentStep: 'visibility',
  completedSteps: [],
  summaries: { location: 'Nigeria · Lagos', exam: 'Primary FRCA · Mar 2027' },
  completion: 100,
  isFinished: true,
  hasPhoto: false,
  photoUrl: null,
  answers: {
    location: { countries: ['NG'], homeCountry: 'NG', regionId: 'ng-la', timezone: 'Africa/Lagos' },
    profession: {
      professionId: 'anaesthetist',
      educationLevelId: 'postgraduate',
      about: 'Revising physiology every evening.',
    },
    exam: { exams: [{ examId: 'primary-frca', month: '2027-03' }] },
    subjects: { subjects: ['Physiology', 'Pharmacology'], weakAreas: ['Physics'] },
    'study-style': { languages: ['en'], sessionMinutes: 45, partnerLevel: 'any' },
  },
} as OnboardingProgress;

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <ProfilePage />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  Object.values(feed).forEach((mock) => mock.mockReset());
  Object.values(onboarding).forEach((mock) => mock.mockReset());
  feed.profile.mockResolvedValue(PROFILE);
  feed.personPosts.mockResolvedValue({ items: [], nextCursor: null });
  feed.saved.mockResolvedValue({ items: [], nextCursor: null });
  onboarding.getProgress.mockResolvedValue(PROGRESS);
  onboarding.getProfession.mockResolvedValue({
    id: 'anaesthetist',
    label: 'Anaesthetist',
    categoryId: 'health',
  });
  onboarding.listProfessionCategories.mockResolvedValue([{ id: 'health', label: 'Health' }]);
  onboarding.listEducationLevels.mockResolvedValue([
    { id: 'postgraduate', label: 'Postgraduate degree' },
  ]);
  onboarding.listLanguages.mockResolvedValue([{ code: 'en', name: 'English' }]);
  onboarding.listExams.mockResolvedValue([{ id: 'primary-frca', name: 'Primary FRCA' }]);
});

describe('your profile with the API', () => {
  it('shows your saved profession, exam, About you and place in the header', async () => {
    renderPage();
    expect((await screen.findAllByText('Anaesthetist · Primary FRCA')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Revising physiology every evening.').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Lagos, Nigeria').length).toBeGreaterThan(0);
    // Nothing from the sample profile.
    expect(screen.queryByText('Medical doctor · Final FRCA')).toBeNull();
  });

  it('fills About from your saved answers, not the sample', async () => {
    renderPage();
    const tabs = await screen.findByRole('tablist', { name: 'Profile sections' });
    fireEvent.click(within(tabs).getByRole('tab', { name: /About/ }));

    expect(await screen.findByText('Primary FRCA')).toBeTruthy();
    expect(screen.getByText('Exam day March 2027')).toBeTruthy();
    expect(screen.getByText('Physiology')).toBeTruthy();
    expect(screen.getByText('Pharmacology')).toBeTruthy();
    expect(screen.getByText('Physics')).toBeTruthy();
    expect(screen.getByText('Health')).toBeTruthy();
    expect(screen.getByText('Postgraduate degree')).toBeTruthy();
    expect(screen.getByText('English')).toBeTruthy();
    expect(screen.getByText('45 min')).toBeTruthy();
    expect(screen.getByText('Any level')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('October 2026')).toBeTruthy());
    expect(screen.queryByText('Final FRCA')).toBeNull();
  });

  it('offers Try again when your answers can’t load', async () => {
    onboarding.getProgress.mockRejectedValue(new Error('offline'));
    renderPage();
    const tabs = await screen.findByRole('tablist', { name: 'Profile sections' });
    fireEvent.click(within(tabs).getByRole('tab', { name: /About/ }));
    // The answers are asked for twice before Try again shows.
    const retry = await screen.findByRole('button', { name: 'Try again' }, { timeout: 5000 });
    onboarding.getProgress.mockResolvedValue(PROGRESS);
    fireEvent.click(retry);
    expect(await screen.findByText('Primary FRCA')).toBeTruthy();
  });
});

describe('Account (your profile)', () => {
  beforeEach(() => {
    useSettingsStore.setState({
      personal: { firstName: 'Daniel', lastName: 'Ubani', email: 'daniel@example.com' },
    });
  });

  it('shows who you are, with Edit profile and Settings going to Settings', async () => {
    renderPage();
    expect((await screen.findAllByRole('heading', { level: 1, name: 'Daniel Ubani' })).length).toBe(
      2,
    );
    const edit = await screen.findAllByRole('link', { name: 'Edit profile' });
    expect(edit[0]!.getAttribute('href')).toBe('/settings/profile?from=profile');
    expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/settings');
    expect(screen.getAllByText('followers').length).toBeGreaterThan(0);
  });

  it('opens the Share your profile popup', async () => {
    renderPage();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Share profile' }))[0]!);
    expect(useFeedUi.getState().overlay).toEqual({
      kind: 'share',
      target: { type: 'profile', id: 'me' },
    });
  });

  it('creates a post or a reel from the +', async () => {
    renderPage();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Create' }))[0]!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Create reel' }));
    expect(useFeedUi.getState().overlay).toEqual({ kind: 'composer', mode: 'reel' });
  });

  it('adds to your story from the +, after Create post and Create reel', async () => {
    useStoryUi.setState({ overlay: null });
    renderPage();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Create' }))[0]!);
    const items = screen.getAllByRole('menuitem').map((item) => item.textContent);
    expect(items).toEqual(['Create post', 'Create reel', 'Add to your story']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add to your story' }));
    expect(useStoryUi.getState().overlay).toEqual({ kind: 'create' });
  });

  it('switches between Posts, Saved and About', async () => {
    renderPage();
    const tabs = await screen.findByRole('tablist', { name: 'Profile sections' });
    expect(
      within(tabs)
        .getAllByRole('tab')
        .map((tab) => tab.textContent),
    ).toEqual(['Posts', 'Saved', 'About']);
    expect(within(tabs).getByRole('tab', { name: 'Posts' }).getAttribute('aria-selected')).toBe(
      'true',
    );

    fireEvent.keyDown(within(tabs).getByRole('tab', { name: 'Posts' }), { key: 'ArrowRight' });
    expect(within(tabs).getByRole('tab', { name: 'Saved' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(await screen.findByText('Nothing saved yet')).toBeTruthy();

    fireEvent.click(within(tabs).getByRole('tab', { name: 'About' }));
    const panel = screen.getByRole('tabpanel');
    expect(await within(panel).findByText('Primary FRCA')).toBeTruthy();
    expect(within(panel).getByText('45 min')).toBeTruthy();
  });
});

describe('sittingOfMonth', () => {
  it('turns "2027-09" into the date tile', () => {
    expect(sittingOfMonth('2027-09')).toEqual({
      month: 'SEP',
      day: '2027',
      date: 'September 2027',
    });
  });

  it('gives nothing without a month', () => {
    expect(sittingOfMonth('')).toBeNull();
  });
});
