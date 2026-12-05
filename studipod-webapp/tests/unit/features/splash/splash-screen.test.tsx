import { act, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Session } from '@/features/authentication/api/contract';
import { SplashScreen } from '@/features/splash/components/splash-screen';
import { SplashView } from '@/features/splash/components/splash-view';
import { messages } from '@/i18n/messages';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

function sessionFor(onboardingCompleted: boolean): Session {
  return {
    accessToken: 'token',
    accessTokenExpiresAt: '2026-12-02T10:15:00.000Z',
    candidate: {
      id: 'c1',
      email: 'amara.okafor@example.com',
      firstName: 'Amara',
      lastName: 'Okafor',
      emailVerified: true,
      onboardingCompleted,
      homeIntroSeen: true,
    },
  };
}

function withIntl(children: ReactNode) {
  return (
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
}

describe('SplashView', () => {
  it('shows the logo, tagline, progress bar and footer at launch', () => {
    render(withIntl(<SplashView phase="launch" year={2026} />));

    expect(screen.getByRole('img', { name: 'StudiPod' })).toBeTruthy();
    expect(screen.getByText('Practise for your exam with the right partner.')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Starting StudiPod' })).toBeTruthy();
    expect(screen.queryByText('Getting things ready…')).toBeNull();
    expect(screen.getByText('© 2026 StudiPod. All rights reserved.')).toBeTruthy();
  });

  it('adds the status line while loading', () => {
    render(withIntl(<SplashView phase="loading" year={2026} />));

    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.getByText('Getting things ready…')).toBeTruthy();
  });

  it.each([
    ['slow', 'This is taking longer than usual'],
    ['offline', 'You’re offline'],
  ] as const)('offers Try again in the %s state', (phase, title) => {
    const onRetry = vi.fn();
    render(withIntl(<SplashView phase={phase} year={2026} onRetry={onRetry} />));

    expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe('SplashScreen', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    replace.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['an onboarded', sessionFor(true), '/home'],
    ['a not yet onboarded', sessionFor(false), '/onboarding'],
    ['a signed-out', null, '/login'],
  ] as const)('sends %s candidate to %s once the logo is shown', async (_, session, route) => {
    render(withIntl(<SplashScreen year={2026} check={() => Promise.resolve(session)} />));

    await act(() => vi.advanceTimersByTimeAsync(0));
    // next/image reports the load after the image decodes, on a later tick.
    await act(async () => {
      fireEvent.load(screen.getByRole('img', { name: 'StudiPod' }));
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(replace).toHaveBeenCalledWith(route);
  });

  it('keeps the splash up until the logo has loaded, even after a fast check', async () => {
    render(withIntl(<SplashScreen year={2026} check={() => Promise.resolve(null)} />));

    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(replace).not.toHaveBeenCalled();
  });

  it('still leaves the splash if the logo fails to load', async () => {
    render(withIntl(<SplashScreen year={2026} check={() => Promise.resolve(null)} />));

    await act(() => vi.advanceTimersByTimeAsync(0));
    fireEvent.error(screen.getByRole('img', { name: 'StudiPod' }));

    expect(replace).toHaveBeenCalledWith('/login');
  });

  it('serves the logo as a static, preloaded file rather than through the optimiser', () => {
    render(withIntl(<SplashView phase="launch" year={2026} />));

    const logo = screen.getByRole('img', { name: 'StudiPod' });
    const src = logo.getAttribute('src') ?? '';
    expect(new URL(src, 'http://localhost').pathname).toBe('/images/studipod-logo-reverse.png');
    expect(logo.getAttribute('loading')).not.toBe('lazy');
  });
});
