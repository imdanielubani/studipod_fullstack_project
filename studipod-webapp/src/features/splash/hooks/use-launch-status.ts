import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

import type { CheckSession, SessionStatus } from '@/features/authentication/api/check-session';
import { useOnlineStatus } from '@/hooks/use-online-status';

/** What the splash shows while the start-up session check runs (design 09 · Splash Screen). */
export type LaunchPhase = 'launch' | 'loading' | 'slow' | 'offline';

/** Progress bar alone first; the "Getting things ready" line joins it after this delay. */
export const LOADING_MESSAGE_DELAY_MS = 1_500;
/** No answer by now means a network problem: show "This is taking longer than usual". */
export const SLOW_CONNECTION_DELAY_MS = 8_000;
/** Pause between background retries after a failed check. */
export const RETRY_DELAY_MS = 2_000;

type UseLaunchStatusOptions = {
  checkSession: CheckSession;
  onResolved: (status: SessionStatus) => void;
  /** Full page reload; replaceable for tests. */
  reload?: () => void;
};

const reloadPage = (): void => window.location.reload();

type LaunchStatus = {
  phase: LaunchPhase;
  retry: () => void;
};

/**
 * Runs the session check, retrying failures in the background until it gets an answer.
 * There is no minimum display time: the splash closes as soon as the check resolves.
 * Offline, no check runs; when the connection returns the page reloads, as designed.
 */
export function useLaunchStatus({
  checkSession,
  onResolved,
  reload = reloadPage,
}: UseLaunchStatusOptions): LaunchStatus {
  const isOnline = useOnlineStatus();
  const [elapsedPhase, setElapsedPhase] = useState<'launch' | 'loading' | 'slow'>('launch');
  const [attempt, setAttempt] = useState(0);
  const wasOffline = useRef(false);

  const resolve = useEffectEvent((status: SessionStatus) => onResolved(status));
  const check = useEffectEvent((signal: AbortSignal) => checkSession(signal));
  const reloadOnReconnect = useEffectEvent(() => reload());

  useEffect(() => {
    if (!isOnline) {
      wasOffline.current = true;
      return;
    }
    if (wasOffline.current) {
      reloadOnReconnect();
      return;
    }

    const controller = new AbortController();
    const timers = [
      setTimeout(
        () => setElapsedPhase((phase) => (phase === 'launch' ? 'loading' : phase)),
        LOADING_MESSAGE_DELAY_MS,
      ),
      setTimeout(() => setElapsedPhase('slow'), SLOW_CONNECTION_DELAY_MS),
    ];
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const run = async (): Promise<void> => {
      try {
        const status = await check(controller.signal);
        if (!controller.signal.aborted) resolve(status);
      } catch {
        // Network or server failure: keep trying quietly; the slow state explains the wait.
        if (!controller.signal.aborted) retryTimer = setTimeout(() => void run(), RETRY_DELAY_MS);
      }
    };
    void run();

    return () => {
      controller.abort();
      timers.forEach(clearTimeout);
      clearTimeout(retryTimer);
    };
  }, [isOnline, attempt]);

  const retry = useCallback(() => {
    // Offline, a fresh load is the only useful retry (the service worker serves the
    // matching offline page if the network is still down).
    if (!navigator.onLine) {
      reload();
      return;
    }
    setElapsedPhase('loading');
    setAttempt((count) => count + 1);
  }, [reload]);

  return { phase: isOnline ? elapsedPhase : 'offline', retry };
}
