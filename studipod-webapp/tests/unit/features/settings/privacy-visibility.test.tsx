import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MessagesApi } from '@/features/messaging/api';
import { useMessagingSettings } from '@/features/messaging/hooks/use-messaging-settings';
import type { OnboardingApi, OnboardingProgress } from '@/features/onboarding/api';
import { createMockOnboardingApi } from '../../../support/mocks/onboarding/mock-onboarding-api';
import { PrivacySettings } from '@/features/settings/components/sections/privacy-settings';
import {
  answerOf,
  DEFAULT_VISIBILITY,
  detailsOf,
  visibilityOf,
} from '@/features/settings/hooks/use-profile-visibility';
import {
  COOKIE_CHOICES_KEY,
  readCookieChoices,
  writeCookieChoices,
} from '@/features/settings/lib/cookie-choices';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { messages } from '@/i18n/messages';

const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), error: (content: unknown) => notifyError(content), dismiss: vi.fn() },
}));

vi.mock('@/features/sessions/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  sessionsSource: () => 'http',
}));

const onboarding = {
  getProgress: vi.fn<OnboardingApi['getProgress']>(),
  saveStep: vi.fn<OnboardingApi['saveStep']>(),
};
vi.mock('@/features/onboarding/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadOnboardingApi: () => Promise.resolve(onboarding),
}));

const messaging = {
  presenceSettings: vi.fn<MessagesApi['presenceSettings']>(),
  setPresenceSettings: vi.fn<MessagesApi['setPresenceSettings']>(),
};
vi.mock('@/features/messaging/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  messagesSource: () => 'http',
  loadMessagesApi: () => Promise.resolve(messaging),
}));

const PROGRESS: OnboardingProgress = {
  currentStep: 'visibility',
  completedSteps: [],
  summaries: {
    profession: 'Anaesthetist · Postgraduate',
    exam: 'Final FRCA · Sep 2027',
    'exam-days': '15–16 Sep 2027',
  },
  completion: 90,
  answers: {
    profession: { professionId: 'anaesthetist', educationLevelId: 'postgraduate' },
    exam: { exams: [{ examId: 'gb-final-frca', month: '2027-09' }] },
    visibility: {
      visibility: 'invite-only',
      showProfession: false,
      showEducationLevel: true,
      showExamDate: true,
      showAvailability: false,
    },
  },
  isFinished: true,
  hasPhoto: false,
};

function renderPrivacy() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <PrivacySettings />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return client;
}

const radio = (name: RegExp) => screen.getByRole('radio', { name });
const toggle = (name: RegExp) => screen.getByRole('switch', { name });

beforeEach(() => {
  onboarding.getProgress.mockReset();
  onboarding.saveStep.mockReset();
  messaging.presenceSettings.mockReset();
  messaging.setPresenceSettings.mockReset();
  messaging.presenceSettings.mockResolvedValue({
    showOnline: true,
    readReceipts: true,
    whoCanMessage: 'everyone',
  });
  notifyError.mockClear();
  useSettingsStore.getState().reset();
});

describe('visibility answers', () => {
  it('reads the saved answer, with the Settings-only choices on when missing', () => {
    expect(visibilityOf(PROGRESS.answers)).toEqual({
      visibility: 'invite-only',
      showProfession: false,
      showEducation: true,
      showExam: true,
      showAvailability: false,
      useActivity: true,
    });
    expect(visibilityOf({})).toEqual(DEFAULT_VISIBILITY);
    expect(visibilityOf({ visibility: { visibility: 'nobody' } as never })).toEqual(
      DEFAULT_VISIBILITY,
    );
  });

  it('sends every choice in the API’s names', () => {
    expect(answerOf({ ...DEFAULT_VISIBILITY, showEducation: false, showExam: false })).toEqual({
      visibility: 'same-exam',
      showProfession: true,
      showEducationLevel: false,
      showExamDate: false,
      showAvailability: true,
      useActivity: true,
    });
  });

  it('takes the candidate’s details from the server’s summaries', () => {
    expect(detailsOf(PROGRESS)).toEqual({
      profession: 'Anaesthetist',
      education: 'Postgraduate',
      exam: 'Final FRCA · Sep 2027',
      examName: 'Final FRCA',
      studyDays: '15–16 Sep 2027',
    });
    const levelOnly: OnboardingProgress = {
      ...PROGRESS,
      summaries: { profession: 'Postgraduate' },
      answers: { profession: { professionId: null, educationLevelId: 'postgraduate' } },
    };
    expect(detailsOf(levelOnly)).toMatchObject({
      profession: '',
      education: 'Postgraduate',
      exam: '',
      examName: '',
      studyDays: '',
    });
  });
});

describe('Privacy & visibility with the API', () => {
  it('shows the saved choices and the candidate’s own details', async () => {
    onboarding.getProgress.mockResolvedValue(PROGRESS);
    renderPrivacy();
    await waitFor(() =>
      expect((radio(/Only people I invite/) as HTMLInputElement).checked).toBe(true),
    );
    expect(toggle(/^Profession/).getAttribute('aria-checked')).toBe('false');
    expect(toggle(/When you’re usually free/).getAttribute('aria-checked')).toBe('false');
    expect(toggle(/Use my activity/).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Anaesthetist')).toBeTruthy();
    expect(screen.getByText('Final FRCA · Sep 2027')).toBeTruthy();
    expect(screen.getByText('Your study days: 15–16 Sep 2027')).toBeTruthy();
    expect(screen.getByText('Shown in search and recommendations for Final FRCA.')).toBeTruthy();
  });

  it('saves every choice with the change and keeps what the server returns', async () => {
    onboarding.getProgress.mockResolvedValue(PROGRESS);
    onboarding.saveStep.mockImplementation((_step, answer) =>
      Promise.resolve({
        ...PROGRESS,
        answers: { ...PROGRESS.answers, visibility: answer as never },
      }),
    );
    const client = renderPrivacy();
    await waitFor(() => expect(toggle(/^Profession/).hasAttribute('disabled')).toBe(false));

    fireEvent.click(toggle(/^Profession/));
    // Shows before the server answers (the save below hasn't resolved yet).
    await waitFor(() => expect(toggle(/^Profession/).getAttribute('aria-checked')).toBe('true'));
    await waitFor(() =>
      expect(onboarding.saveStep).toHaveBeenCalledWith('visibility', {
        visibility: 'invite-only',
        showProfession: true,
        showEducationLevel: true,
        showExamDate: true,
        showAvailability: false,
        useActivity: true,
      }),
    );

    fireEvent.click(radio(/Everyone on StudiPod/));
    await waitFor(() =>
      expect(onboarding.saveStep).toHaveBeenLastCalledWith(
        'visibility',
        expect.objectContaining({ visibility: 'everyone', showProfession: true }),
      ),
    );
    await waitFor(() =>
      expect(
        (client.getQueryData(['onboarding', 'progress']) as OnboardingProgress).answers.visibility
          ?.visibility,
      ).toBe('everyone'),
    );
  });

  it('goes back and says why when it can’t be saved', async () => {
    onboarding.getProgress.mockResolvedValue(PROGRESS);
    onboarding.saveStep.mockRejectedValue(new Error('offline'));
    renderPrivacy();
    await waitFor(() => expect(toggle(/Use my activity/).hasAttribute('disabled')).toBe(false));
    fireEvent.click(toggle(/Use my activity/));
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Couldn’t save your privacy choice' }),
      ),
    );
    expect(toggle(/Use my activity/).getAttribute('aria-checked')).toBe('true');
  });

  it('keeps the controls disabled while loading and offers Try again when loading fails', async () => {
    onboarding.getProgress.mockRejectedValue(new Error('offline'));
    renderPrivacy();
    expect(toggle(/^Profession/).hasAttribute('disabled')).toBe(true);
    expect(
      await screen.findByText('Couldn’t load your privacy choices', undefined, { timeout: 4000 }),
    ).toBeTruthy();
    expect(onboarding.saveStep).not.toHaveBeenCalled();

    onboarding.getProgress.mockResolvedValue(PROGRESS);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(toggle(/^Profession/).hasAttribute('disabled')).toBe(false));
    expect(screen.queryByText('Couldn’t load your privacy choices')).toBeNull();
  });

  it('says what is missing when a detail isn’t added', async () => {
    onboarding.getProgress.mockResolvedValue({ ...PROGRESS, summaries: {}, answers: {} });
    renderPrivacy();
    await waitFor(() => expect(screen.getAllByText('Not added yet')).toHaveLength(3));
    expect(screen.getByText('No study days added yet')).toBeTruthy();
    expect(screen.getByText('Shown in search and recommendations for your exam.')).toBeTruthy();
  });
});

describe('Messages settings refresh what they change', () => {
  it('reloads open chats after read receipts and Find partners after online status', async () => {
    messaging.setPresenceSettings.mockResolvedValue({
      showOnline: false,
      readReceipts: false,
      whoCanMessage: 'everyone',
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useMessagingSettings(), { wrapper });
    await act(async () => {
      await result.current.save({ readReceipts: false });
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['messages', 'thread'] });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['partners'] });
    await act(async () => {
      await result.current.save({ showOnline: false });
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['partners'] });
  });
});

describe('the dev mock keeps Settings’ choices like the API', () => {
  it('keeps the Settings-only choices when the onboarding step is saved again', async () => {
    vi.useFakeTimers();
    try {
      const api = createMockOnboardingApi();
      const step = {
        visibility: 'same-exam' as const,
        showProfession: true,
        showEducationLevel: true,
        showExamDate: true,
      };
      const first = api.saveStep('visibility', {
        ...step,
        showAvailability: false,
        useActivity: false,
      });
      await vi.runAllTimersAsync();
      expect((await first).answers.visibility).toMatchObject({ showAvailability: false });
      const again = api.saveStep('visibility', { ...step, visibility: 'everyone' });
      await vi.runAllTimersAsync();
      expect((await again).answers.visibility).toEqual({
        ...step,
        visibility: 'everyone',
        showAvailability: false,
        useActivity: false,
      });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('cookie choices', () => {
  beforeEach(() => window.localStorage.removeItem(COOKIE_CHOICES_KEY));

  it('are remembered in this browser and read back after a reload', () => {
    expect(readCookieChoices()).toBeNull();
    useSettingsStore.getState().update('cookies', { analytics: true });
    expect(readCookieChoices()).toEqual({ analytics: true, preferences: true });

    useSettingsStore.getState().reset();
    expect(useSettingsStore.getState().cookies.analytics).toBe(false);
    useSettingsStore.getState().loadCookieChoices();
    expect(useSettingsStore.getState().cookies.analytics).toBe(true);
  });

  it('ignore a broken saved value', () => {
    window.localStorage.setItem(COOKIE_CHOICES_KEY, '{"analytics":"yes"}');
    expect(readCookieChoices()).toBeNull();
    window.localStorage.setItem(COOKIE_CHOICES_KEY, 'not json');
    expect(readCookieChoices()).toBeNull();
    writeCookieChoices({ analytics: false, preferences: false });
    expect(readCookieChoices()).toEqual({ analytics: false, preferences: false });
  });

  it('Analytics in Privacy is the saved choice', async () => {
    onboarding.getProgress.mockResolvedValue(PROGRESS);
    renderPrivacy();
    fireEvent.click(toggle(/Analytics cookies/));
    expect(readCookieChoices()?.analytics).toBe(true);
  });
});
