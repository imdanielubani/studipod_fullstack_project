'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { NAV_BACK, NAV_FORWARD } from '@/components/motion/page-transition';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { TextAction } from '@/features/authentication/components/auth-parts';
import { useSessionStore } from '@/stores/session-store';

import { loadOnboardingApi, type OnboardingProgress } from '../api';
import { onboardingKeys } from '../hooks/use-onboarding';
import { STEP_COUNT, STEP_IDS, stepNumber, stepRoute } from '../lib/steps';
import { StepFrame } from './step-frame';
import { formatDatesInText } from '@/lib/utilities/date-text';

/**
 * Welcome back: what is saved so far and where the candidate left off. "Continue where I left
 * off" slides forward to that step. "Start again" clears every answer, so it is a quiet link
 * under the summary (not in the Back position) and asks first.
 */
export function ResumeView({ progress }: { progress: OnboardingProgress }) {
  const t = useTranslations('Onboarding');
  const router = useRouter();
  const queryClient = useQueryClient();
  const firstName = useSessionStore((state) => state.session?.candidate.firstName);
  const current = progress.currentStep;
  const number = stepNumber(current);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const restart = useMutation({
    mutationFn: async () => (await loadOnboardingApi()).restart(),
    onSuccess: (next) => {
      setIsConfirmOpen(false);
      queryClient.setQueryData(onboardingKeys.progress, next);
      router.push(stepRoute('welcome'), { transitionTypes: [NAV_BACK] });
    },
  });

  const saved = STEP_IDS.filter(
    (step) =>
      step !== 'welcome' && progress.completedSteps.includes(step) && progress.summaries[step],
  );

  return (
    <StepFrame
      title={firstName ? t('Resume.title', { name: firstName }) : t('Resume.titleNoName')}
      subtitle={t('Resume.subtitle', { number, total: STEP_COUNT })}
      primaryLabel={t('Resume.continue')}
      onPrimary={() => router.push(stepRoute(current), { transitionTypes: [NAV_FORWARD] })}
      isSaving={restart.isPending}
    >
      <section
        aria-label={t('Resume.savedLabel')}
        className="flex flex-col gap-3 rounded-xl border border-line bg-canvas p-5"
      >
        <ul className="flex enter-stagger flex-col gap-3">
          {saved.map((step) => (
            <li key={step} className="flex items-center gap-3">
              <span
                aria-hidden
                className="grid size-6 shrink-0 place-items-center rounded-full bg-success-bg"
              >
                <Image
                  src="/icons/onboarding/check-bold-14-success.svg"
                  alt=""
                  width={14}
                  height={14}
                  unoptimized
                />
              </span>
              <span className="flex min-w-0 flex-1 flex-col md:flex-row md:items-center md:gap-3">
                <span className="flex-1 text-body-md font-medium text-fg">
                  {t(`Steps.${step}`)}
                </span>
                <span className="text-body-sm text-fg-secondary md:text-right md:whitespace-nowrap">
                  {formatDatesInText(progress.summaries[step] ?? '')}
                </span>
              </span>
            </li>
          ))}
          <li className="hidden items-center gap-3 md:flex">
            <span
              aria-hidden
              className="grid size-6 shrink-0 place-items-center rounded-full border border-focus bg-surface text-caption font-medium text-link"
            >
              {number}
            </span>
            <span className="text-body-md font-medium text-link">
              {t('Resume.next', { step: t(`Steps.${current}`) })}
            </span>
          </li>
        </ul>
      </section>
      <p className="flex flex-wrap items-center gap-1 text-body-md text-fg-secondary">
        {t('Resume.startAgainLead')}
        <TextAction onClick={() => setIsConfirmOpen(true)} className="text-body-md">
          {t('Resume.startAgain')}
        </TextAction>
      </p>
      <Dialog
        open={isConfirmOpen}
        labelledBy="start-again-title"
        describedBy="start-again-body"
        onDismiss={() => {
          setIsConfirmOpen(false);
          restart.reset();
        }}
        className="md:w-[460px]"
      >
        <div className="flex flex-col gap-2">
          <h2 id="start-again-title" className="text-h3 font-semibold text-fg">
            {t('Resume.confirmTitle')}
          </h2>
          <p id="start-again-body" className="text-body-md text-fg-secondary">
            {t('Resume.confirmBody')}
          </p>
        </div>
        {restart.isError ? (
          <Alert tone="danger" title={t('Resume.clearErrorTitle')}>
            {t('Common.loadErrorBody')}
          </Alert>
        ) : null}
        <DialogActions>
          <Button
            variant="secondary"
            onClick={() => setIsConfirmOpen(false)}
            disabled={restart.isPending}
          >
            {t('Resume.confirmCancel')}
          </Button>
          <Button
            variant="danger"
            isLoading={restart.isPending}
            loadingLabel={t('Resume.confirmClearing')}
            onClick={() => restart.mutate()}
          >
            {t('Resume.confirmAction')}
          </Button>
        </DialogActions>
      </Dialog>
    </StepFrame>
  );
}
