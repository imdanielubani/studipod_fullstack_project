import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Candidate, Session } from '@/features/authentication/api/contract';
import type { OnboardingProgress } from '@/features/onboarding/api';
import { NoMatchesView } from '@/features/onboarding/components/finish/no-matches-view';
import { OnboardingEntry } from '@/features/onboarding/components/onboarding-entry';
import { OnboardingRequired } from '@/features/onboarding/components/onboarding-required';
import { onboardingKeys } from '@/features/onboarding/hooks/use-onboarding';
import { isOpenDuringOnboarding } from '@/features/onboarding/lib/required-onboarding';
import {
  forgetReturnPath,
  readReturnPath,
  rememberReturnPath,
} from '@/features/onboarding/lib/return-path';
import { WelcomeStep } from '@/features/onboarding/steps/welcome-step';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

const push = vi.fn();
const replace = vi.fn();
let pathname = '/messages';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace }),
  usePathname: () => pathname,
}));

const CANDIDATE: Candidate = {
  id: 'c1',
  email: 'daniel.ubani@nhs.net',
  firstName: 'Daniel',
  lastName: 'Ubani',
  emailVerified: true,
  onboardingCompleted: false,
  homeIntroSeen: false,
};

function sessionFor(candidate: Partial<Candidate> = {}): Session {
  return {
    accessToken: 'token-1',
    accessTokenExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    candidate: { ...CANDIDATE, ...candidate },
  };
}

const FRESH: OnboardingProgress = {
  currentStep: 'welcome',
  completedSteps: [],
  summaries: {},
  completion: 0,
  answers: {},
  isFinished: false,
  hasPhoto: false,
};

function renderWith(ui: ReactNode, progress: OnboardingProgress = FRESH) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(onboardingKeys.progress, progress);
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

function openPage(path: string) {
  const [route] = path.split('?');
  pathname = route ?? path;
  window.history.pushState({}, '', path);
}

function renderAppPage() {
  return renderWith(
    <OnboardingRequired>
      <p>App page</p>
    </OnboardingRequired>,
  );
}

beforeEach(() => {
  push.mockClear();
  replace.mockClear();
  window.sessionStorage.clear();
  window.localStorage.clear();
  useSessionStore.getState().clearSession();
  useSessionStore.setState({ endReason: null, endings: 0 });
  useSessionStore.getState().setSession(sessionFor());
  openPage('/messages');
});

afterEach(() => {
  forgetReturnPath();
});

describe('isOpenDuringOnboarding', () => {
  it('keeps Help and the account settings open, and nothing else', () => {
    for (const path of [
      '/help',
      '/help/contact',
      '/help/articles/delete-account',
      '/settings',
      '/settings/personal-information',
      '/settings/security',
      '/settings/connected-accounts',
      '/settings/account-standing',
      '/settings/data',
      '/settings/delete-account',
      '/settings/terms/privacy',
    ]) {
      expect(isOpenDuringOnboarding(path), path).toBe(true);
    }
    for (const path of [
      '/home',
      '/messages',
      '/partners',
      '/sessions/new',
      '/groups/g1',
      '/calendar',
      '/notifications',
      '/settings/notifications',
      '/settings/profile',
      '/settings/location',
      '/helpful',
      '/no-such-page',
    ]) {
      expect(isOpenDuringOnboarding(path), path).toBe(false);
    }
  });
});

describe('OnboardingRequired', () => {
  it.each(['/home', '/messages?chat=c9', '/sessions/new', '/settings/notifications'])(
    'sends %s to onboarding without showing the page, remembering it',
    async (path) => {
      openPage(path);
      renderAppPage();

      expect(screen.queryByText('App page')).toBeNull();
      await waitFor(() => expect(replace).toHaveBeenCalledWith('/onboarding'));
      expect(push).not.toHaveBeenCalled();
      expect(readReturnPath('c1')).toBe(path);
    },
  );

  it.each(['/help', '/help/contact', '/settings', '/settings/delete-account'])(
    'keeps %s open during onboarding',
    (path) => {
      openPage(path);
      renderAppPage();

      expect(screen.getByText('App page')).toBeTruthy();
      expect(replace).not.toHaveBeenCalled();
    },
  );

  it('opens every page once onboarding is finished', () => {
    useSessionStore.getState().setSession(sessionFor({ onboardingCompleted: true }));
    renderAppPage();

    expect(screen.getByText('App page')).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    expect(readReturnPath('c1')).toBeNull();
  });

  it('opens the app as soon as onboarding finishes, without a reload', () => {
    openPage('/help');
    const { rerender } = renderAppPage();
    openPage('/home');
    act(() => useSessionStore.getState().markOnboardingCompleted());
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <NextIntlClientProvider locale="en-GB" messages={messages}>
          <OnboardingRequired>
            <p>App page</p>
          </OnboardingRequired>
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByText('App page')).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe('resuming onboarding', () => {
  it('starts a first visit at Welcome', async () => {
    renderWith(<OnboardingEntry />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/onboarding/welcome'));
  });

  it('offers to continue at the step the candidate stopped at', () => {
    renderWith(<OnboardingEntry />, {
      ...FRESH,
      currentStep: 'profession',
      completedSteps: ['welcome', 'location'],
    });

    expect(
      screen.getByText('You’re on step 3 of 8. Everything you’ve saved so far is below.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue where I left off' }));
    expect(push).toHaveBeenCalledWith('/onboarding/profession', {
      transitionTypes: ['nav-forward'],
    });
  });
});

describe('after finishing', () => {
  it('goes to the page the candidate wanted before set-up', () => {
    rememberReturnPath('c1', '/messages?chat=c9');
    useSessionStore.getState().markOnboardingCompleted();
    renderWith(<NoMatchesView examName="Final FRCA" />);

    const action = screen.getByRole('link', { name: 'Continue' });
    expect(action.getAttribute('href')).toBe('/messages?chat=c9');
    fireEvent.click(action);
    expect(readReturnPath('c1')).toBeNull();
  });

  it('goes Home when no page was wanted', () => {
    renderWith(<NoMatchesView examName="Final FRCA" />);

    expect(screen.getByRole('link', { name: 'Go to my dashboard' }).getAttribute('href')).toBe(
      '/home',
    );
  });

  it('never keeps an unsafe page, or one another account wanted', () => {
    rememberReturnPath('c1', 'https://evil.example/home');
    expect(readReturnPath('c1')).toBeNull();
    rememberReturnPath('c1', '//evil.example');
    expect(readReturnPath('c1')).toBeNull();

    rememberReturnPath('someone-else', '/messages');
    expect(readReturnPath('c1')).toBeNull();
  });
});

describe('Welcome: email verified note', () => {
  it('says the email is verified', () => {
    renderWith(<WelcomeStep progress={FRESH} />);

    const note = screen.getByRole('status');
    expect(note.textContent).toContain('Your email daniel.ubani@nhs.net is verified');
    expect(screen.queryByText(/Signed in with/)).toBeNull();
  });

  it.each([
    ['google', 'Signed in with Google'],
    ['apple', 'Signed in with Apple'],
  ] as const)('says when the candidate signed in with %s', (provider, label) => {
    useSessionStore.getState().setSession(sessionFor(), provider);
    renderWith(<WelcomeStep progress={FRESH} />);

    expect(screen.getByText(label)).toBeTruthy();
  });

  it('remembers the provider after a reload of the tab, and forgets it on log out', () => {
    useSessionStore.getState().setSession(sessionFor(), 'google');
    // A reload restores the session without saying how it started.
    useSessionStore.setState({ session: null, signInProvider: null });
    useSessionStore.getState().setSession(sessionFor());
    expect(useSessionStore.getState().signInProvider).toBe('google');

    useSessionStore.getState().clearSession('log-out');
    useSessionStore.getState().setSession(sessionFor());
    expect(useSessionStore.getState().signInProvider).toBeNull();
  });

  it('is not shown while the email is still unverified', () => {
    useSessionStore.getState().setSession(sessionFor({ emailVerified: false }));
    renderWith(<WelcomeStep progress={FRESH} />);

    expect(screen.queryByText(/is verified/)).toBeNull();
  });

  it('is not shown once Welcome is done', () => {
    const progress = { ...FRESH, currentStep: 'location' as const, completedSteps: ['welcome'] };
    renderWith(<WelcomeStep progress={progress as OnboardingProgress} />);

    expect(screen.queryByText(/is verified/)).toBeNull();
  });

  it('stays away once dismissed', () => {
    const { unmount } = renderWith(<WelcomeStep progress={FRESH} />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText(/is verified/)).toBeNull();
    unmount();

    renderWith(<WelcomeStep progress={FRESH} />);
    expect(screen.queryByText(/is verified/)).toBeNull();
  });
});
