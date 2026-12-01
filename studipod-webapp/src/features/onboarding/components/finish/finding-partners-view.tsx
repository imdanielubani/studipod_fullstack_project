'use client';

import { useQueryClient } from '@tanstack/react-query';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utilities/cn';
import { useSessionStore } from '@/stores/session-store';

import { onboardingKeys, useOnboardingProgress } from '../../hooks/use-onboarding';
import { ONBOARDING_ROUTES } from '../../lib/steps';
import {
  finishKeys,
  useFinishOnboarding,
  usePrimaryExamName,
  useRequiredStepsDone,
} from './finish-data';
import { FinishFrame } from './finish-frame';

/** Each line stays on screen at least this long, so the sequence reads even on a fast reply. */
export const CHECKLIST_STEP_MS = 700;
/** Pause on the finished checklist before moving on to All set. */
export const CHECKLIST_HOLD_MS = 500;
const LINE_COUNT = 3;

type LineState = 'done' | 'active' | 'pending';

/**
 * 09 Finding your study partners: finishes onboarding and shows a checklist that ticks over
 * line by line (spinner, then a check, and the text turns primary). Once the reply is in and
 * every line is ticked, the result goes into the cache and All set takes over; with no
 * matches All set shows "No matches yet". If the call fails, an alert with Try again takes
 * the checklist's place.
 */
export function FindingPartnersView() {
  const t = useTranslations('Onboarding.Finish.Finding');
  const tCommon = useTranslations('Onboarding.Common');
  const router = useRouter();
  const queryClient = useQueryClient();
  const markOnboardingCompleted = useSessionStore((state) => state.markOnboardingCompleted);
  const { data: progress } = useOnboardingProgress();
  const exam = usePrimaryExamName(progress);
  const canFinish = useRequiredStepsDone();
  const finish = useFinishOnboarding(canFinish);
  const [elapsedSteps, setElapsedSteps] = useState(0);

  // Advance one line every CHECKLIST_STEP_MS, whatever the API does.
  useEffect(() => {
    if (elapsedSteps >= LINE_COUNT || finish.isError) return undefined;
    const timer = window.setTimeout(() => setElapsedSteps((step) => step + 1), CHECKLIST_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [elapsedSteps, finish.isError]);

  const result = finish.data;
  // The last line only ticks once the reply is in.
  const doneCount = Math.min(elapsedSteps, result ? LINE_COUNT : LINE_COUNT - 1);
  const isComplete = doneCount === LINE_COUNT;

  useEffect(() => {
    if (!isComplete || !result) return undefined;
    const timer = window.setTimeout(() => {
      queryClient.setQueryData(onboardingKeys.progress, result.progress);
      queryClient.setQueryData(finishKeys.matches, result.matches);
      markOnboardingCompleted();
      router.replace(ONBOARDING_ROUTES.allSet);
    }, CHECKLIST_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [isComplete, result, queryClient, router, markOnboardingCompleted]);

  const lines = [
    exam.name ? t('matching', { exam: exam.name }) : t('matchingNoExam'),
    t('comparing'),
    t('ranking'),
  ];
  const stateOf = (index: number): LineState =>
    index < doneCount ? 'done' : index === doneCount ? 'active' : 'pending';

  const retry = () => {
    setElapsedSteps(0);
    void finish.refetch();
  };

  return (
    <FinishFrame>
      {finish.isError ? null : (
        // The wrapper takes part in the stagger; the tile inside rotates.
        <span aria-hidden className="shrink-0">
          <Image
            src="/icons/onboarding/spinner-80-brand-tile.svg"
            alt=""
            width={80}
            height={80}
            unoptimized
            className="size-20 animate-spin motion-reduce:animate-none"
          />
        </span>
      )}
      <h1 className="text-h2 font-semibold text-fg md:text-h1 md:font-bold">{t('title')}</h1>

      {finish.isError ? (
        <div className="flex w-full flex-col items-center gap-4">
          <Alert tone="danger" title={t('errorTitle')} className="text-left">
            {t('errorBody')}
          </Alert>
          <Button variant="secondary" isLoading={finish.isFetching} onClick={retry}>
            {tCommon('tryAgain')}
          </Button>
        </div>
      ) : (
        <>
          <ol
            aria-label={t('listLabel')}
            aria-live="polite"
            className="flex w-full flex-col gap-3 rounded-lg border border-line bg-canvas px-5 py-4 text-left"
          >
            {lines.map((label, index) => (
              <ChecklistLine key={index} label={label} state={stateOf(index)} />
            ))}
          </ol>
          <p className="text-caption text-fg-tertiary">{t('caption')}</p>
        </>
      )}
    </FinishFrame>
  );
}

function ChecklistLine({ label, state }: { label: string; state: LineState }) {
  const t = useTranslations('Onboarding.Finish.Finding');
  const status = { done: t('done'), active: t('inProgress'), pending: t('pending') }[state];

  return (
    <li className="flex items-center gap-3">
      <span aria-hidden className="grid size-6 shrink-0 place-items-center">
        {state === 'done' ? (
          <span className="grid size-6 animate-pop place-items-center rounded-full bg-success-bg">
            <Image
              src="/icons/onboarding/check-bold-14-success.svg"
              alt=""
              width={14}
              height={14}
              unoptimized
            />
          </span>
        ) : state === 'active' ? (
          <Image
            src="/icons/onboarding/spinner-24-brand.svg"
            alt=""
            width={24}
            height={24}
            unoptimized
            className="animate-spin motion-reduce:animate-none"
          />
        ) : null}
      </span>
      <span
        className={cn(
          'flex-1 text-body-md transition-colors duration-200 ease-out',
          state === 'done' ? 'text-fg' : 'text-fg-secondary',
        )}
      >
        {label}
        <span className="sr-only"> {status}</span>
      </span>
    </li>
  );
}
