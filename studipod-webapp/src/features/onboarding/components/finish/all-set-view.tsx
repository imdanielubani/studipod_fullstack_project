'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useSessionStore } from '@/stores/session-store';

import type { OnboardingProgress, PartnerMatch } from '../../api';
import { useOnboardingProgress } from '../../hooks/use-onboarding';
import { useAfterOnboardingPath } from '../../hooks/use-return-path';
import { CompletionRing } from './completion-ring';
import { useMatches, useRequiredStepsDone, usePrimaryExamName } from './finish-data';
import { FinishFrame } from './finish-frame';
import { MatchList } from './match-list';
import { NoMatchesView } from './no-matches-view';
import { PhotoDialog } from './photo-dialog';

/**
 * 10 All set: the matches found for the candidate, or "No matches yet" when there are none.
 * After a page reload the matches are fetched again. While loading: a quiet spinner (shown
 * only after 300ms); if loading fails: an alert with Try again.
 */
export function AllSetView() {
  const t = useTranslations('Onboarding.Finish.AllSet');
  const tCommon = useTranslations('Onboarding.Common');
  const matches = useMatches(useRequiredStepsDone());
  const progress = useOnboardingProgress();
  const exam = usePrimaryExamName(progress.data);

  if (matches.data && progress.data && exam.isSettled) {
    return matches.data.length === 0 ? (
      <NoMatchesView examName={exam.name} />
    ) : (
      <MatchesView progress={progress.data} matches={matches.data} examName={exam.name} />
    );
  }

  if (matches.isError || progress.isError) {
    const retry = () => {
      if (matches.isError) void matches.refetch();
      if (progress.isError) void progress.refetch();
    };
    return (
      <FinishFrame>
        <div className="flex w-full flex-col items-center gap-4">
          <Alert tone="danger" title={t('loadErrorTitle')} className="text-left">
            {t('loadErrorBody')}
          </Alert>
          <Button
            variant="secondary"
            isLoading={matches.isFetching || progress.isFetching}
            onClick={retry}
          >
            {tCommon('tryAgain')}
          </Button>
        </div>
      </FinishFrame>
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
      <span className="sr-only">{tCommon('loading')}</span>
    </div>
  );
}

type MatchesViewProps = {
  progress: OnboardingProgress;
  matches: readonly PartnerMatch[];
  examName: string | null;
};

function MatchesView({ progress, matches, examName }: MatchesViewProps) {
  const t = useTranslations('Onboarding.Finish.AllSet');
  const firstName = useSessionStore((state) => state.session?.candidate.firstName);
  // A new key per opening, so every photo dialog starts empty.
  const [photoSession, setPhotoSession] = useState(0);
  const [isPhotoOpen, setIsPhotoOpen] = useState(false);
  const isComplete = progress.completion >= 100;
  const after = useAfterOnboardingPath();

  const title = isComplete
    ? t('completeTitle')
    : firstName
      ? t('title', { name: firstName })
      : t('titleNoName');
  // With people on related exams too, the line says so.
  const hasRelated = matches.some((match) => match.matchKind === 'category');
  const subtitle = examName
    ? t(hasRelated ? 'subtitleRelated' : 'subtitle', { count: matches.length, exam: examName })
    : t(hasRelated ? 'subtitleRelatedNoExam' : 'subtitleNoExam', { count: matches.length });

  return (
    <>
      <FinishFrame
        action={{
          label: after.isReturning ? t('continue') : t('seeMatches'),
          href: after.href,
          onClick: after.onLeave,
        }}
      >
        <CompletionRing percent={progress.completion} />
        <h1 className="text-h2 font-semibold text-fg md:text-h1 md:font-bold">{title}</h1>
        <p className="text-body-lg text-fg-secondary">{subtitle}</p>
        <MatchList matches={matches} />
        {progress.hasPhoto ? null : (
          <button
            type="button"
            onClick={() => {
              setPhotoSession((session) => session + 1);
              setIsPhotoOpen(true);
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            <Image
              src="/icons/onboarding/plus-16-brand.svg"
              alt=""
              width={16}
              height={16}
              unoptimized
            />
            {t('addPhoto')}
          </button>
        )}
      </FinishFrame>
      {/* Outside the frame, so the content's entrance doesn't apply to the dialog. */}
      {photoSession > 0 ? (
        <PhotoDialog key={photoSession} open={isPhotoOpen} onClose={() => setIsPhotoOpen(false)} />
      ) : null}
    </>
  );
}
