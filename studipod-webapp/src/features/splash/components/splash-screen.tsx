'use client';

import { useRouter } from 'next/navigation';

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

/** Shown on every app start: signed in → Home, signed out or expired → Log in. */
export function SplashScreen({ year, check = checkSession }: SplashScreenProps) {
  const router = useRouter();

  const { phase, retry } = useLaunchStatus({
    checkSession: check,
    onResolved: (status: SessionStatus) =>
      router.replace(status === 'signed-in' ? ROUTES.home : ROUTES.login),
  });

  return <SplashView phase={phase} year={year} onRetry={retry} />;
}
