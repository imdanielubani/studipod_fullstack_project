import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CheckSession } from '@/features/authentication/api/check-session';
import type { Session } from '@/features/authentication/api/contract';
import {
  LOADING_MESSAGE_DELAY_MS,
  MAX_RETRY_DELAY_MS,
  RETRY_DELAY_MS,
  retryDelay,
  SLOW_CONNECTION_DELAY_MS,
  useLaunchStatus,
} from '@/features/splash/hooks/use-launch-status';

const pending: CheckSession = () => new Promise<Session | null>(() => undefined);

const SESSION: Session = {
  accessToken: 'token',
  accessTokenExpiresAt: '2026-12-02T10:15:00.000Z',
  candidate: {
    id: 'c1',
    email: 'amara.okafor@example.com',
    firstName: 'Amara',
    lastName: 'Okafor',
    emailVerified: true,
    onboardingCompleted: true,
    homeIntroSeen: true,
  },
};

function setOnline(isOnline: boolean): void {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(isOnline);
}

function renderLaunch(checkSession: CheckSession) {
  const onResolved = vi.fn();
  const reload = vi.fn();
  const view = renderHook(() => useLaunchStatus({ checkSession, onResolved, reload }));
  return { ...view, onResolved, reload };
}

describe('useLaunchStatus', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setOnline(true);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reports the session as soon as the check resolves', async () => {
    const { onResolved } = renderLaunch(() => Promise.resolve(SESSION));

    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(onResolved).toHaveBeenCalledWith(SESSION);
  });

  it('moves from launch to loading to slow while the check is unanswered', async () => {
    const { result } = renderLaunch(pending);
    expect(result.current.phase).toBe('launch');

    await act(() => vi.advanceTimersByTimeAsync(LOADING_MESSAGE_DELAY_MS));
    expect(result.current.phase).toBe('loading');

    await act(() => vi.advanceTimersByTimeAsync(SLOW_CONNECTION_DELAY_MS));
    expect(result.current.phase).toBe('slow');
  });

  it('retries a failed check in the background', async () => {
    const checkSession = vi
      .fn<CheckSession>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(null);
    const { onResolved } = renderLaunch(checkSession);

    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS));

    expect(checkSession).toHaveBeenCalledTimes(2);
    expect(onResolved).toHaveBeenCalledWith(null);
  });

  it('backs off between retries, up to 30 seconds', async () => {
    expect([1, 2, 3, 4, 5, 9].map(retryDelay)).toEqual([
      2_000, 4_000, 8_000, 16_000, 30_000, 30_000,
    ]);
    expect(MAX_RETRY_DELAY_MS).toBe(30_000);

    const checkSession = vi.fn<CheckSession>().mockRejectedValue(new TypeError('Failed to fetch'));
    renderLaunch(checkSession);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(checkSession).toHaveBeenCalledTimes(1);

    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(checkSession).toHaveBeenCalledTimes(2);
    await act(() => vi.advanceTimersByTimeAsync(3_999));
    expect(checkSession).toHaveBeenCalledTimes(2);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(checkSession).toHaveBeenCalledTimes(3);
  });

  it('restarts the check and returns to loading when Try again is pressed', async () => {
    const checkSession = vi.fn<CheckSession>(pending);
    const { result } = renderLaunch(checkSession);
    await act(() => vi.advanceTimersByTimeAsync(SLOW_CONNECTION_DELAY_MS));
    expect(result.current.phase).toBe('slow');

    act(() => result.current.retry());

    expect(result.current.phase).toBe('loading');
    expect(checkSession).toHaveBeenCalledTimes(2);
    expect(checkSession.mock.calls[0]?.[0].aborted).toBe(true);
  });

  it('shows offline without checking when the browser has no connection', () => {
    setOnline(false);
    const checkSession = vi.fn<CheckSession>(pending);

    const { result } = renderLaunch(checkSession);

    expect(result.current.phase).toBe('offline');
    expect(checkSession).not.toHaveBeenCalled();
  });

  it('reloads when the connection comes back', () => {
    setOnline(false);
    const { reload } = renderLaunch(pending);

    setOnline(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads straight away when Try again is pressed offline', () => {
    setOnline(false);
    const { result, reload } = renderLaunch(pending);

    act(() => result.current.retry());

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('switches to offline when the connection drops during the check', () => {
    const { result } = renderLaunch(pending);

    setOnline(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });

    expect(result.current.phase).toBe('offline');
  });
});
