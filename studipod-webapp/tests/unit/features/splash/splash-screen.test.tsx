import { act, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { checkSession } from '@/features/authentication/api/check-session';
import { SplashScreen } from '@/features/splash/components/splash-screen';
import { SplashView } from '@/features/splash/components/splash-view';
import messages from '@/i18n/messages/en-GB.json';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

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
    ['signed-in', '/home'],
    ['signed-out', '/login'],
  ] as const)('sends a %s candidate to %s', async (status, route) => {
    render(withIntl(<SplashScreen year={2026} check={() => Promise.resolve(status)} />));

    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(replace).toHaveBeenCalledWith(route);
  });

  it('fails closed to Log in until the candidate session endpoint exists', async () => {
    await expect(checkSession(new AbortController().signal)).resolves.toBe('signed-out');
  });
});
