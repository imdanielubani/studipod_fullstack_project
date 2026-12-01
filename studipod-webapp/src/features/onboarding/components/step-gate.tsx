'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

import type { OnboardingProgress } from '../api';
import { useOnboardingProgress } from '../hooks/use-onboarding';

/**
 * Renders a step once the saved answers have loaded, so every form starts from what the
 * candidate entered before. While loading: a quiet spinner (it fades in only after 300ms,
 * so a fast load never flashes). If loading fails: an alert with Try again.
 */
export function StepGate({ children }: { children: (progress: OnboardingProgress) => ReactNode }) {
  const t = useTranslations('Onboarding.Common');
  const { data, isError, refetch, isFetching } = useOnboardingProgress();

  if (data) return children(data);

  if (isError) {
    return (
      <div className="flex flex-col items-start gap-4">
        <Alert tone="danger" title={t('loadErrorTitle')}>
          {t('loadErrorBody')}
        </Alert>
        <Button variant="secondary" isLoading={isFetching} onClick={() => void refetch()}>
          {t('tryAgain')}
        </Button>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="flex flex-1 animate-fade-in items-center justify-center py-16 [animation-delay:300ms]"
    >
      <Image
        src="/icons/onboarding/spinner-24-brand.svg"
        alt=""
        width={24}
        height={24}
        unoptimized
        className="animate-spin motion-reduce:animate-none"
      />
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}
