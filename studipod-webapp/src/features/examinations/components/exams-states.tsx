'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { Bone } from '@/features/app-shell/components/page-states';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

const CARD = 'rounded-xl border border-line bg-surface';

type ExamsErrorProps = {
  onRetry: () => void;
  /** The failed request's id, for support; left out when there is none. */
  reference: string | null;
};

/**
 * Couldn't load (design "couldn’t load (error)"): a large card under the page header with
 * Try again and a support reference. It pops in once and is announced.
 */
export function ExamsError({ onRetry, reference }: ExamsErrorProps) {
  const t = useTranslations('Exams.error');
  const titleId = useId();
  return (
    <section
      role="alert"
      aria-labelledby={titleId}
      className="flex min-h-[420px] flex-1 animate-pop flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-surface px-5 py-10 text-center md:gap-4 md:px-10 md:py-12"
    >
      <span
        aria-hidden
        className="grid size-14 place-items-center rounded-full bg-danger-bg text-icon-danger md:size-16"
      >
        <ShellIcon name="alert" size={30} />
      </span>
      <h2 id={titleId} className="text-h3 font-semibold text-fg md:text-h2">
        {t('title')}
      </h2>
      <p className="text-body-md text-fg-secondary">{t('body')}</p>
      <Button size="md" onClick={onRetry} className="h-12 w-full md:h-10 md:w-auto">
        <ShellIcon name="refresh" size={18} />
        {t('retry')}
      </Button>
      {reference ? (
        <p className="text-caption text-fg-tertiary">{t('reference', { reference })}</p>
      ) : null}
    </section>
  );
}

/** List skeleton (design "Exams — loading"): one exam card and the add-more hint. */
export function ExamsListSkeleton() {
  const t = useTranslations('Exams');
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-4 md:gap-6">
      <span className="sr-only">{t('loading')}</span>
      <div
        className={cn(
          CARD,
          'flex flex-col gap-4 p-4 md:flex-row md:items-center md:gap-5 md:px-6 md:py-5',
        )}
      >
        <div className="flex flex-1 items-center gap-3 md:gap-5">
          <Bone className="size-11 shrink-0 rounded-lg md:size-14" />
          <div className="flex flex-1 flex-col gap-2">
            <Bone className="h-5 w-3/5 max-w-[320px]" />
            <Bone className="h-3.5 w-2/5 max-w-[260px]" />
            <Bone className="h-3 w-1/3 max-w-[200px]" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-4 md:flex md:gap-8">
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex flex-col gap-2 md:w-28">
              <Bone className="h-5 w-16" />
              <Bone className="h-2.5 w-20" />
            </div>
          ))}
        </div>
      </div>
      <Bone className="h-24 rounded-xl" />
    </div>
  );
}

/** Detail skeleton (design "Exam detail — loading"): header with tabs, then two columns of cards. */
export function ExamDetailSkeleton() {
  const t = useTranslations('Exams.detail');
  return (
    <div role="status" aria-busy="true" className="@container/exam flex flex-col gap-4 md:gap-6">
      <span className="sr-only">{t('loading')}</span>
      <Bone className="hidden h-4 w-[220px] md:block" />
      <div className={cn(CARD, 'flex flex-col gap-5 p-4 md:px-6 md:py-5')}>
        <div className="flex items-center gap-3 md:gap-5">
          <Bone className="size-11 shrink-0 rounded-lg md:size-14" />
          <div className="flex flex-1 flex-col gap-2">
            <Bone className="h-6 w-3/5 max-w-[360px]" />
            <Bone className="h-3.5 w-2/5 max-w-[300px]" />
            <Bone className="h-3 w-1/3 max-w-[240px]" />
          </div>
        </div>
        <div className="flex gap-6">
          {[0, 1, 2].map((index) => (
            <Bone key={index} className="h-3.5 w-24" />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-4 md:gap-6 @min-[1000px]/exam:flex-row">
        {['flex-1', '@min-[1000px]/exam:w-[352px] @min-[1000px]/exam:flex-none'].map((column) => (
          <div key={column} className={cn('flex flex-col gap-4 md:gap-6', column)}>
            {[0, 1].map((card) => (
              <div key={card} className={cn(CARD, 'flex flex-col gap-4 p-5')}>
                <Bone className="h-4.5 w-40" />
                {[0, 1, 2, 3].map((line) => (
                  <Bone key={line} className="h-3.5 w-full" />
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
