'use client';

import { useTranslations } from 'next-intl';

import { Alert, AlertAction } from '@/components/ui/alert';
import { Bone } from '@/features/app-shell/components/page-states';
import { useOnboardingProgress } from '@/features/onboarding/hooks/use-onboarding';

import { StudyDaysEditor } from './study-days-editor';

/**
 * `/availability`: the study days and times from onboarding ("When are you available to
 * study?"), kept up to date after setup. Waits for the saved answers, then hands them to the
 * editor; while loading a calendar-shaped skeleton holds the space, and a failed load offers
 * Try again.
 */
export function AvailabilityPage() {
  const t = useTranslations('Availability');
  const progress = useOnboardingProgress();

  return (
    <section aria-labelledby="availability-title" className="flex animate-fade-in flex-col gap-5">
      <h1
        id="availability-title"
        className="sr-only md:not-sr-only md:text-h1 md:font-bold md:text-fg"
      >
        {t('title')}
      </h1>
      {progress.data ? (
        <StudyDaysEditor progress={progress.data} />
      ) : progress.isError ? (
        <Alert
          tone="danger"
          title={t('loadErrorTitle')}
          actions={
            <AlertAction icon="refresh" onClick={() => void progress.refetch()}>
              {t('tryAgain')}
            </AlertAction>
          }
        >
          {t('loadErrorBody')}
        </Alert>
      ) : (
        <AvailabilitySkeleton label={t('loading')} />
      )}
    </section>
  );
}

function AvailabilitySkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-5">
      <span className="sr-only">{label}</span>
      <div className="flex flex-col gap-2">
        <Bone className="h-4 w-4/5 max-w-[480px]" />
        <Bone className="h-4 w-2/5 max-w-[260px]" />
      </div>
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <Bone className="h-[392px] w-full rounded-xl lg:w-[338px] lg:shrink-0" />
        <div className="flex flex-1 flex-col gap-3">
          <Bone className="h-5 w-40" />
          <Bone className="h-[124px] rounded-lg" />
          <Bone className="h-[124px] rounded-lg" />
        </div>
      </div>
    </div>
  );
}
