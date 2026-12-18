'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { afterLogInPath, ROUTES } from '@/constants/routes';
import { checkSession, type CheckSession } from '@/features/authentication/api/check-session';
import type { Session } from '@/features/authentication/api/contract';

import { useLaunchStatus } from '../hooks/use-launch-status';
import { markLaunched } from '../lib/launch-memory';
import { SplashView } from './splash-view';

type SplashScreenProps = {
  year: number;
  /** Replaceable for tests; defaults to the real start-up session check. */
  check?: CheckSession;
};

/** The check has not answered yet. */
const PENDING = 'pending';

/**
 * Shown on every app start: signed in → Home (or onboarding until it is finished),
 * signed out or expired → Log in.
 * It leaves only when the session check has answered and the logo is on screen, so a fast
 * check never skips the splash before the logo appears.
 */
export function SplashScreen({ year, check = checkSession }: SplashScreenProps) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null | typeof PENDING>(PENDING);
  const [isLogoShown, setIsLogoShown] = useState(false);

  const { phase, retry } = useLaunchStatus({ checkSession: check, onResolved: setSession });

  useEffect(() => {
    if (session === PENDING || !isLogoShown) return;
    markLaunched();
    router.replace(session ? afterLogInPath(session.candidate, null) : ROUTES.login);
  }, [session, isLogoShown, router]);

  return (
    <SplashView
      phase={phase}
      year={year}
      onRetry={retry}
      onLogoShown={() => setIsLogoShown(true)}
    />
  );
}
