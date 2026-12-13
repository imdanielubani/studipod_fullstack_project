'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { ROUTES } from '@/constants/routes';
import { useSessionStore } from '@/stores/session-store';

import { isOpenDuringOnboarding } from '../lib/required-onboarding';
import { rememberReturnPath } from '../lib/return-path';

function currentPath(pathname: string): string {
  return `${pathname}${typeof window === 'undefined' ? '' : window.location.search}`;
}

/**
 * Onboarding is required: until it is finished, an app page opened any way (a typed URL, a
 * bookmark, an email link, Back) leads to onboarding, which resumes where the candidate
 * stopped. The page they wanted is remembered, so finishing takes them there. Help & support
 * and the account settings stay open (see isOpenDuringOnboarding). Nothing shows while
 * leaving, so the page never flashes. Once onboarding finishes, the app opens as normal.
 * Sits inside SessionGate, so a session is always there.
 */
export function OnboardingRequired({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const candidate = useSessionStore((state) => state.session?.candidate);
  const mustOnboard =
    candidate !== undefined && !candidate.onboardingCompleted && !isOpenDuringOnboarding(pathname);
  const candidateId = candidate?.id;

  useEffect(() => {
    if (!mustOnboard || !candidateId) return;
    rememberReturnPath(candidateId, currentPath(pathname));
    // Replace, so Back doesn't return to the page that sent them here.
    router.replace(ROUTES.onboarding);
  }, [mustOnboard, candidateId, pathname, router]);

  return mustOnboard ? null : <>{children}</>;
}
