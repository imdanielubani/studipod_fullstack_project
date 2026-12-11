import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { SessionGate } from '@/features/authentication/components/session-gate';
import { OnboardingShell } from '@/features/onboarding/components/onboarding-shell';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Onboarding');
  return { title: t('metaTitle') };
}

/** The shell persists across steps, so only the step itself transitions. */
export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return (
    <SessionGate>
      <OnboardingShell>{children}</OnboardingShell>
    </SessionGate>
  );
}
