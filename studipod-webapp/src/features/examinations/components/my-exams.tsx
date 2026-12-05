'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { useHomeClock } from '@/features/dashboard/hooks/use-home-clock';
import { PRESELECTED_COUNTRY } from '@/features/onboarding/components/location/location-data';
import { cn } from '@/lib/utilities/cn';

import {
  SAMPLE_ERROR_REFERENCE,
  sampleExamList,
  type ExamsPreview,
  type SampleExam,
} from '../lib/sample-exams';
import { ExamCard } from './exam-card';
import { ExamsError, ExamsListSkeleton } from './exams-states';
import { RemoveExamDialog } from './remove-exam-dialog';
import { RequestExamDialog } from './request-exam-dialog';

const LINK =
  'rounded-sm text-body-md font-medium whitespace-nowrap text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none';

type Status = 'ready' | 'loading' | 'error';

/**
 * My examinations (design 13): the exams the candidate is preparing for. Exams are added
 * from the Exam directory only, so this page views and removes them; the last one can't be
 * removed. UI only: the list is sample data and removing changes the screen only.
 */
export function MyExams({ preview }: { preview: ExamsPreview }) {
  const t = useTranslations('Exams');
  const now = useHomeClock();
  const [status, setStatus] = useState<Status>(
    preview === 'loading' ? 'loading' : preview === 'error' ? 'error' : 'ready',
  );
  const [exams, setExams] = useState<readonly SampleExam[]>(() => sampleExamList(preview));
  const [removing, setRemoving] = useState<SampleExam | null>(null);
  const [isRemoveOpen, setIsRemoveOpen] = useState(false);
  const [isRequestOpen, setIsRequestOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Where focus goes once the remove dialog has closed.
  const focusAfterClose = useRef<HTMLElement | null>(null);

  usePhonePageHeader({ title: t('title'), backHref: SHELL_ROUTES.home, hasTabBar: true });

  // Arriving from the Exam directory with a new exam: confirm it once.
  useEffect(() => {
    const added = exams.find((exam) => exam.isNew);
    if (!added) return;
    notify.success({
      id: 'exam-added',
      title: t('toast.addedTitle'),
      description: t('toast.addedBody', { exam: added.name }),
      dismissLabel: t('toast.dismiss'),
    });
    // Only on arrival, not after later changes to the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const askToRemove = (exam: SampleExam) => {
    focusAfterClose.current = null;
    setRemoving(exam);
    setIsRemoveOpen(true);
  };

  const cancelRemove = () => {
    setIsRemoveOpen(false);
    focusAfterClose.current = removing
      ? document.querySelector<HTMLElement>(`[data-exam-more="${removing.id}"]`)
      : null;
  };

  const confirmRemove = () => {
    if (!removing) return;
    setIsRemoveOpen(false);
    setExams((current) => current.filter((exam) => exam.id !== removing.id));
    notify.success({
      id: 'exam-removed',
      title: t('toast.removedTitle'),
      description: t('toast.removedBody', { exam: removing.name }),
      dismissLabel: t('toast.dismiss'),
    });
    // The card is gone: put focus somewhere stable.
    focusAfterClose.current = headingRef.current;
  };

  // Try again replaces the focused button: keep the candidate's place at the heading.
  const retry = () => {
    setStatus('ready');
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  const restoreFocus = () => {
    focusAfterClose.current?.focus();
    focusAfterClose.current = null;
  };

  return (
    <div className="@container/exams flex flex-1 flex-col gap-4 md:gap-6">
      <header className="flex flex-col gap-1">
        {/* Phones show the title in the top bar; the heading stays for screen readers. */}
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="sr-only text-h1 font-bold tracking-[-0.015em] text-fg outline-none md:not-sr-only"
        >
          {t('title')}
        </h1>
        <p className="text-body-sm text-fg-secondary md:text-body-md">
          <span className="md:hidden">{t('subtitleShort')}</span>
          <span className="hidden md:inline">{t('subtitle')}</span>
        </p>
      </header>

      {status === 'loading' ? <ExamsListSkeleton /> : null}
      {status === 'error' ? (
        <ExamsError onRetry={retry} reference={SAMPLE_ERROR_REFERENCE} />
      ) : null}
      {status === 'ready' ? (
        <>
          <ul aria-label={t('listLabel')} className="flex enter-stagger flex-col gap-4 md:gap-6">
            {exams.map((exam, index) => (
              <ExamCard
                key={exam.id}
                exam={exam}
                isPrimary={index === 0}
                canRemove={exams.length > 1}
                now={now}
                onRemove={askToRemove}
              />
            ))}
          </ul>
          <AddMoreHint onRequest={() => setIsRequestOpen(true)} />
        </>
      ) : null}

      <RemoveExamDialog
        open={isRemoveOpen}
        examName={removing?.name ?? ''}
        onCancel={cancelRemove}
        onConfirm={confirmRemove}
        onClosed={restoreFocus}
      />
      {/* The same popup as the Exam directory's; nothing is sent yet. */}
      <RequestExamDialog
        open={isRequestOpen}
        onClose={() => setIsRequestOpen(false)}
        initialCategory="medical"
        initialCountry={PRESELECTED_COUNTRY}
        initialName=""
      />
    </div>
  );
}

/**
 * How to add another exam (design "Add more hint"): a dashed card on tablet and desktop; a
 * full-width primary button and a "Request it" line on phones. Request opens the popup.
 */
function AddMoreHint({ onRequest }: { onRequest: () => void }) {
  const t = useTranslations('Exams.addMore');
  return (
    <>
      <div className="hidden animate-enter items-center gap-4 rounded-xl border border-dashed border-line-strong px-6 py-5 [animation-delay:120ms] md:flex">
        <span
          aria-hidden
          className="grid size-11 shrink-0 place-items-center rounded-full bg-subtle text-icon-strong"
        >
          <ShellIcon name="plus" size={20} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-body-md font-medium text-fg">{t('title')}</p>
          <p className="text-body-sm text-fg-secondary">{t('body')}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-x-4 gap-y-2">
          <Link
            href={SHELL_ROUTES.examDirectory}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            <ShellIcon name="plus" size={16} className="text-icon-strong" />
            {t('browse')}
          </Link>
          <button type="button" onClick={onRequest} className={cn(LINK, 'cursor-pointer')}>
            {t('request')}
          </button>
        </div>
      </div>

      <div className="flex animate-enter flex-col items-center gap-4 [animation-delay:120ms] md:hidden">
        <Link
          href={SHELL_ROUTES.examDirectory}
          className={cn(buttonVariants({ size: 'default' }), 'w-full')}
        >
          <ShellIcon name="plus" size={18} />
          {t('browse')}
        </Link>
        <p className="text-body-sm text-fg-secondary">
          {t('notListed')}{' '}
          <button
            type="button"
            onClick={onRequest}
            className={cn(LINK, 'inline-flex h-11 cursor-pointer items-center text-body-sm')}
          >
            {t('requestShort')}
          </button>
        </p>
      </div>
    </>
  );
}
