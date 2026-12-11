import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Link from 'next/link';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Candidate } from '@/features/authentication/api/contract';
import { HomeIntro } from '@/features/dashboard/components/intro/home-intro';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

const markHomeIntroSeen = vi.fn<() => Promise<void>>();
vi.mock('@/features/onboarding/api', () => ({
  loadOnboardingApi: () => Promise.resolve({ markHomeIntroSeen }),
}));

const CANDIDATE: Candidate = {
  id: 'c1',
  email: 'daniel@example.com',
  firstName: 'Daniel',
  lastName: 'Ubani',
  emailVerified: true,
  onboardingCompleted: true,
  homeIntroSeen: false,
};

function signIn(homeIntroSeen: boolean) {
  useSessionStore.setState({
    session: {
      accessToken: 'token',
      accessTokenExpiresAt: '2026-12-05T10:15:00.000Z',
      candidate: { ...CANDIDATE, homeIntroSeen },
    },
  });
}

function renderIntro(isForced = false) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <nav>
          <Link href="/partners">Find partners</Link>
          <Link href="/sessions">Sessions</Link>
          <Link href="/messages">Messages</Link>
        </nav>
        <HomeIntro isForced={isForced} firstName="Daniel" exam="Final FRCA" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const welcomeTitle = () => screen.queryByRole('heading', { name: 'Welcome to StudiPod, Daniel' });
const seenOnAccount = () => useSessionStore.getState().session?.candidate.homeIntroSeen;

describe('Home intro, once per account', () => {
  beforeEach(() => {
    markHomeIntroSeen.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => {
    useSessionStore.setState({ session: null });
  });

  it('welcomes an account that has not seen it, and saves a skip to the account', async () => {
    signIn(false);
    renderIntro();
    expect(welcomeTitle()).toBeTruthy();
    expect(screen.getByText(/prepare for Final FRCA/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));

    expect(seenOnAccount()).toBe(true);
    await waitFor(() => expect(markHomeIntroSeen).toHaveBeenCalledTimes(1));
  });

  it('waits until profile set-up is finished', () => {
    useSessionStore.setState({
      session: {
        accessToken: 'token',
        accessTokenExpiresAt: '2026-12-05T10:15:00.000Z',
        candidate: { ...CANDIDATE, onboardingCompleted: false },
      },
    });
    renderIntro();

    expect(welcomeTitle()).toBeNull();
  });

  it('never shows for an account that has seen it on any device, or when signed out', () => {
    signIn(true);
    const { unmount } = renderIntro();
    expect(welcomeTitle()).toBeNull();
    unmount();

    useSessionStore.setState({ session: null });
    renderIntro();
    expect(screen.queryByRole('heading', { name: /Welcome to StudiPod/ })).toBeNull();
  });

  it('always shows in the intro preview and saves nothing', () => {
    signIn(true);
    renderIntro(true);
    expect(welcomeTitle()).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    expect(markHomeIntroSeen).not.toHaveBeenCalled();
  });

  it('walks the three-step tour with Back, and Done saves it', async () => {
    signIn(false);
    renderIntro();
    fireEvent.click(screen.getByRole('button', { name: 'Take a quick tour' }));

    expect(screen.getByText('Step 1 of 3')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Find a study partner' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(markHomeIntroSeen).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Book practice sessions' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Step 1 of 3')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Message your partners' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Skip tour' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('heading', { name: 'Message your partners' })).toBeNull();
    expect(seenOnAccount()).toBe(true);
    await waitFor(() => expect(markHomeIntroSeen).toHaveBeenCalledTimes(1));
  });

  it('Skip tour ends the tour and saves it', async () => {
    signIn(false);
    renderIntro();
    fireEvent.click(screen.getByRole('button', { name: 'Take a quick tour' }));
    fireEvent.click(screen.getByRole('button', { name: 'Skip tour' }));

    expect(screen.queryByText('Step 1 of 3')).toBeNull();
    await waitFor(() => expect(markHomeIntroSeen).toHaveBeenCalledTimes(1));
  });
});
