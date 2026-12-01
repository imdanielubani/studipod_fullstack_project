'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { ROUTES } from '@/constants/routes';
import {
  checkSession,
  type CheckSession,
  type SessionStatus,
} from '@/features/authentication/api/check-session';

import { useLaunchStatus } from '../hooks/use-launch-status';
import { SplashView } from './splash-view';

type SplashScreenProps = {
  year: number;
  /** Replaceable for tests; defaults to the real start-up session check. */
  check?: CheckSession;
};

/**
 * Shown on every app start: signed in → Home, signed out or expired → Log in.
 * It leaves only when the session check has answered and the logo is on screen, so a fast
 * check never skips the splash before the logo appears.
 */
export function SplashScreen({ year, check = checkSession }: SplashScreenProps) {
  const router = useRouter();
  const [status, setStatus] = useState<SessionStatus | null>(null);
  const [isLogoShown, setIsLogoShown] = useState(false);

  const { phase, retry } = useLaunchStatus({ checkSession: check, onResolved: setStatus });

  useEffect(() => {
    if (status === null || !isLogoShown) return;
    router.replace(status === 'signed-in' ? ROUTES.home : ROUTES.login);
  }, [status, isLogoShown, router]);

  return (
    <SplashView
      phase={phase}
      year={year}
      onRetry={retry}
      onLogoShown={() => setIsLogoShown(true)}
    />
  );
}
