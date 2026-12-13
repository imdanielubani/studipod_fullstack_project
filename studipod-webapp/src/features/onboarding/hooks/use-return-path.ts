'use client';

import type { Route } from 'next';
import { useState } from 'react';

import { ROUTES } from '@/constants/routes';
import { useSessionStore } from '@/stores/session-store';

import { forgetReturnPath, readReturnPath } from '../lib/return-path';

/**
 * Where finishing onboarding leads: the app page the candidate wanted before set-up (when
 * one was remembered), otherwise Home. `isReturning` says which, so the action can read
 * "Continue" rather than "See my matches". `onLeave` forgets the page once they go.
 */
export function useAfterOnboardingPath(): {
  href: Route;
  isReturning: boolean;
  onLeave: () => void;
} {
  const candidateId = useSessionStore((state) => state.session?.candidate.id);
  // Read once: the page stays the same for as long as this screen is open.
  const [returnPath] = useState(() => readReturnPath(candidateId));
  return {
    href: returnPath ?? ROUTES.home,
    isReturning: returnPath !== null,
    onLeave: forgetReturnPath,
  };
}
