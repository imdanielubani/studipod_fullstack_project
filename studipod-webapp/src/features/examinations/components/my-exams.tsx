'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { useHomeClock } from '@/features/dashboard/hooks/use-home-clock';
import { PRESELECTED_COUNTRY } from '@/features/onboarding/components/location/location-data';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';

import { MAX_QUERY_LENGTH, type MyExam } from '../api';
import { useExamProblem } from '../hooks/use-exam-problem';
import { useExamFilters, useMyExams, useRemoveMyExam, useRequestExam } from '../hooks/use-exams';
import { useRecentlyAdded } from '../lib/recently-added';
import { ExamCard } from './exam-card';
import { ExamsError, ExamsListSkeleton } from './exams-states';
import { RemoveExamDialog } from './remove-exam-dialog';
import { RequestExamDialog } from './request-exam-dialog';

const LINK =
  'rounded-sm text-body-md font-medium whitespace-nowrap text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none';

/** Exam cards listed at first and added by each "Show more" (up to 1000 exams). */
const PAGE_SIZE = 20;
/** With more exams than this, a search field filters them by name. */
const SEARCH_FROM = 8;

/**
 * My examinations (design 13): the exams the candidate is preparing for, the main one first.
 * Exams are added from the Exam directory only (up to 1000), so this page views and removes
 * them; the last one can't be removed. Exams added since the page loaded are marked "New".
 * A long list is never rendered whole: 20 cards, then "Show more"; with more than a few
 * exams a search narrows them by name.
 */
export function MyExams() {
  const t = useTranslations('Exams');
  const now = useHomeClock();
  const myExams = useMyExams();
  const filters = useExamFilters();
  const removeExam = useRemoveMyExam();
  const requestExam = useRequestExam();
  const problem = useExamProblem();
  const recentlyAdded = useRecentlyAdded((state) => state.ids);
  const [removing, setRemoving] = useState<MyExam | null>(null);
  const [isRemoveOpen, setIsRemoveOpen] = useState(false);
  const [isRequestOpen, setIsRequestOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [shownCount, setShownCount] = useState(PAGE_SIZE);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Where focus goes once the remove dialog has closed.
  const focusAfterClose = useRef<HTMLElement | null>(null);

  usePhonePageHeader({ title: t('title'), backHref: SHELL_ROUTES.home, hasTabBar: true });

  const askToRemove = (exam: MyExam) => {
    focusAfterClose.current = null;
    removeExam.reset();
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
    removeExam.mutate(removing.id, {
      onSuccess: () => {
        setIsRemoveOpen(false);
        notify.success({
          id: 'exam-removed',
          title: t('toast.removedTitle'),
          description: t('toast.removedBody', { exam: removing.name }),
          dismissLabel: t('toast.dismiss'),
        });
        // The card is gone: put focus somewhere stable.
        focusAfterClose.current = headingRef.current;
      },
    });
  };

  // Try again replaces the focused button: keep the candidate's place at the heading.
  const retry = () => {
    void myExams.refetch();
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  const restoreFocus = () => {
    focusAfterClose.current?.focus();
    focusAfterClose.current = null;
  };

  const exams = myExams.data ?? [];
  const needle = query.trim().toLocaleLowerCase();
  const matching = needle
    ? exams.filter((exam) => exam.name.toLocaleLowerCase().includes(needle))
    : exams;
  const shown = matching.slice(0, shownCount);
  const reference = isApiError(myExams.error) ? (myExams.error.requestId ?? null) : null;
  const options = filters.data;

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

      {myExams.isPending ? <ExamsListSkeleton /> : null}
      {myExams.isError ? <ExamsError onRetry={retry} reference={reference} /> : null}
      {myExams.isSuccess ? (
        <>
          {exams.length > SEARCH_FROM ? (
            <ExamSearch
              query={query}
              onChange={(next) => {
                setQuery(next);
                setShownCount(PAGE_SIZE);
              }}
              shown={shown.length}
              total={matching.length}
            />
          ) : null}
          {needle && matching.length === 0 ? (
            <p className="animate-fade-in text-body-md text-fg-secondary">
              {t('search.none', { query: query.trim() })}
            </p>
          ) : null}
          <ul aria-label={t('listLabel')} className="flex enter-stagger flex-col gap-4 md:gap-6">
            {shown.map((exam) => (
              <ExamCard
                key={exam.id}
                exam={exam}
                isNew={recentlyAdded.includes(exam.id)}
                canRemove={exams.length > 1}
                now={now}
                onRemove={askToRemove}
              />
            ))}
          </ul>
          {shown.length < matching.length ? (
            <button
              type="button"
              onClick={() => setShownCount((count) => count + PAGE_SIZE)}
              className={cn(
                buttonVariants({ variant: 'secondary', size: 'sm' }),
                'h-11 animate-fade-in self-center md:h-9',
              )}
            >
              {t('showMore')}
            </button>
          ) : null}
          <AddMoreHint onRequest={() => setIsRequestOpen(true)} />
        </>
      ) : null}

      <RemoveExamDialog
        open={isRemoveOpen}
        examName={removing?.name ?? ''}
        isRemoving={removeExam.isPending}
        error={removeExam.isError ? problem(removeExam.error) : null}
        onCancel={cancelRemove}
        onConfirm={confirmRemove}
        onClosed={restoreFocus}
      />
      {/* The same popup as the Exam directory's. */}
      <RequestExamDialog
        open={isRequestOpen}
        onClose={() => setIsRequestOpen(false)}
        categories={options?.categories}
        initialCategory={options?.defaultCategory ?? undefined}
        country={options?.homeCountry ?? exams[0]?.countryCode ?? PRESELECTED_COUNTRY}
        initialName=""
        onSend={async (request) => {
          await requestExam.mutateAsync(request);
        }}
      />
    </div>
  );
}

type ExamSearchProps = {
  query: string;
  onChange: (query: string) => void;
  shown: number;
  total: number;
};

/** Narrows a long My exams list by name; says how many show of how many match. */
function ExamSearch({ query, onChange, shown, total }: ExamSearchProps) {
  const t = useTranslations('Exams.search');
  return (
    <div role="search" className="flex animate-fade-in flex-col gap-2">
      <label className="flex h-11 items-center gap-2 rounded-[10px] border border-line bg-surface px-3.5 transition-[border-color,box-shadow] duration-150 ease-out focus-within:border-focus focus-within:shadow-focus md:h-10">
        <ShellIcon name="search" size={18} className="shrink-0 text-icon-strong" />
        <span className="sr-only">{t('label')}</span>
        <input
          type="search"
          value={query}
          maxLength={MAX_QUERY_LENGTH}
          onChange={(event) => onChange(event.target.value)}
          placeholder={t('placeholder')}
          enterKeyHint="search"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-body-md text-fg outline-none placeholder:text-fg-tertiary"
        />
      </label>
      {total > 0 ? (
        <p aria-live="polite" className="text-caption text-fg-tertiary">
          {t('count', { shown, total })}
        </p>
      ) : null}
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
