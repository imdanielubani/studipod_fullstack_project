'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { LOGIN_REASONS, ROUTES } from '@/constants/routes';
import { leaveThisDevice } from '@/features/notifications/lib/leave-device';
import { useSessionStore } from '@/stores/session-store';

import { loadAuthApi } from '../api';
import { classifyAuthError, type AuthFailure } from '../lib/errors';

/**
 * Logs the candidate out and ends on Log in with the "You’ve logged out" toast. Used by the
 * Log out popup and by onboarding's Save & exit. Resolves true once logged out. First this
 * browser stops getting push and the app icon's number goes (never blocking log out).
 */
export function useLogOut() {
  const router = useRouter();
  const clearSession = useSessionStore((state) => state.clearSession);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [failure, setFailure] = useState<AuthFailure | null>(null);

  const logOut = async ({ allDevices }: { allDevices: boolean }): Promise<boolean> => {
    setIsLoggingOut(true);
    setFailure(null);
    try {
      await leaveThisDevice();
      const api = await loadAuthApi();
      await api.logOut({ allDevices });
      clearSession('log-out');
      router.replace(`${ROUTES.login}?reason=${LOGIN_REASONS.signedOut}` as typeof ROUTES.login);
      return true;
    } catch (error: unknown) {
      setFailure(classifyAuthError(error));
      setIsLoggingOut(false);
      return false;
    }
  };

  return { logOut, isLoggingOut, failure };
}
