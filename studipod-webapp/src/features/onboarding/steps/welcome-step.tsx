'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { useSessionStore } from '@/stores/session-store';

import type { StepProps } from '../components/onboarding-step-view';
import { StepFrame } from '../components/step-frame';
import { VerifiedNote } from '../components/verified-note';
import { useSaveStep } from '../hooks/use-onboarding';

const FEATURES = [
  { icon: '/icons/onboarding/book-22-brand.svg', title: 'examTitle', body: 'examBody' },
  { icon: '/icons/onboarding/calendar-22-brand.svg', title: 'freeTitle', body: 'freeBody' },
  {
    icon: '/icons/onboarding/users-22-brand.svg',
    title: 'visibilityTitle',
    body: 'visibilityBody',
  },
] as const;

/**
 * 01 Welcome: what the candidate will set up, and how long it takes. A first visit opens
 * with a note that their email is verified (and how they signed in).
 */
export function WelcomeStep({ progress }: StepProps) {
  const t = useTranslations('Onboarding.Welcome');
  const firstName = useSessionStore((state) => state.session?.candidate.firstName);
  const { save, isSaving, hasError } = useSaveStep('welcome');

  return (
    <StepFrame
      title={firstName ? t('title', { name: firstName }) : t('titleNoName')}
      subtitle={t('subtitle')}
      primaryLabel={t('start')}
      onPrimary={() => save({})}
      isSaving={isSaving}
      hasSaveError={hasError}
    >
      <VerifiedNote isWelcomeDone={progress.completedSteps.includes('welcome')} />
      <ul aria-label={t('listLabel')} className="flex enter-stagger flex-col gap-5">
        {FEATURES.map((feature) => (
          <li key={feature.title} className="flex items-start gap-4">
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-lg bg-brand-soft"
            >
              <Image src={feature.icon} alt="" width={22} height={22} unoptimized />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-body-md font-medium text-fg">{t(feature.title)}</span>
              <span className="text-body-md text-fg-secondary">{t(feature.body)}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="rounded-lg border border-line bg-canvas px-4 py-3 text-body-sm text-fg-secondary">
        {t('note')}
      </p>
    </StepFrame>
  );
}
