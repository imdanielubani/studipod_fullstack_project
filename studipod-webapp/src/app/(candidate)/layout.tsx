import type { ReactNode } from 'react';

import { AppShell } from '@/features/app-shell/components/app-shell';
import { SessionGate } from '@/features/authentication/components/session-gate';
import { OnboardingRequired } from '@/features/onboarding/components/onboarding-required';

/**
 * Signed-in candidate pages share the app shell; it persists while pages change. The gate
 * restores the session after a reload and sends signed-out visitors to Log in. Until
 * onboarding is finished, every page here except Help and the account settings leads to
 * onboarding.
 */
export default function CandidateLayout({ children }: { children: ReactNode }) {
  return (
    <SessionGate>
      <OnboardingRequired>
        <AppShell>{children}</AppShell>
      </OnboardingRequired>
    </SessionGate>
  );
}
