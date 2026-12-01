import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CheckSession, SessionStatus } from '@/features/authentication/api/check-session';
import {
  LOADING_MESSAGE_DELAY_MS,
  RETRY_DELAY_MS,
  SLOW_CONNECTION_DELAY_MS,
  useLaunchStatus,
} from '@/features/splash/hooks/use-launch-status';

const pending: CheckSession = () => new Promise<SessionStatus>(() => undefined);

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

  it('reports the session status as soon as the check resolves', async () => {
    const { onResolved } = renderLaunch(() => Promise.resolve('signed-in'));

    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(onResolved).toHaveBeenCalledWith('signed-in');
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
      .mockResolvedValueOnce('signed-out');
    const { onResolved } = renderLaunch(checkSession);

    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS));

    expect(checkSession).toHaveBeenCalledTimes(2);
    expect(onResolved).toHaveBeenCalledWith('signed-out');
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
