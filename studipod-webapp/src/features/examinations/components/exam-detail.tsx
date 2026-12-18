'use client';

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type KeyboardEvent } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { useHomeClock } from '@/features/dashboard/hooks/use-home-clock';
import { daysUntil } from '@/features/dashboard/lib/sample-home';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';
import { useSessionStore } from '@/stores/session-store';
import { replaceUrlInPlace } from '@/hooks/use-route-search-params';

import type { MyExam } from '../api';
import { useExamProblem } from '../hooks/use-exam-problem';
import { useMyExams, useSaveExamSubjects } from '../hooks/use-exams';
import { DETAIL_TABS, type DetailTab } from '../lib/exam-detail-tabs';
import { examSchedule } from '../lib/exam-schedule';
import { examHref } from '../lib/routes';
import { ExamDates, ExamFact, useScheduleLabel } from './exam-dates';
import { ExamOverview } from './exam-overview';
import { ExamDetailSkeleton, ExamsError } from './exams-states';
import { SubjectsEditor } from './subjects-editor';

type ExamDetailProps = {
  exam: MyExam;
  initialTab: DetailTab;
};

/** Loads one of the candidate's exams: skeleton, then the page, "not found", or Try again. */
export function MyExamPage({ examId, initialTab }: { examId: string; initialTab: DetailTab }) {
  const myExams = useMyExams();

  if (myExams.isPending) return <ExamDetailSkeleton />;
  if (myExams.isError) {
    const reference = isApiError(myExams.error) ? (myExams.error.requestId ?? null) : null;
    return <ExamsError onRetry={() => void myExams.refetch()} reference={reference} />;
  }
  const exam = myExams.data.find((entry) => entry.id === examId);
  if (!exam) notFound();
  return <ExamDetail key={exam.id} exam={exam} initialTab={initialTab} />;
}

/**
 * One exam (design "Exam detail"): breadcrumb, a header with Book a session, then the
 * Overview and Subjects & topics tabs. The tab is kept in the URL (`?tab=subjects`) so it
 * can be linked to; unsaved edits survive switching tabs. Exam details themselves can't be
 * edited. Phones: Back in the top bar, segmented tabs, and a sticky Save on the editor.
 */
export function ExamDetail({ exam, initialTab }: ExamDetailProps) {
  const t = useTranslations('Exams.detail');
  const tExams = useTranslations('Exams');
  const tToast = useTranslations('Exams.toast');
  const now = useHomeClock();
  const saveSubjects = useSaveExamSubjects(exam.id);
  const problem = useExamProblem();
  const [tab, setTab] = useState<DetailTab>(initialTab);
  const idBase = useId();
  const tabRefs = useRef(new Map<DetailTab, HTMLButtonElement>());

  usePhonePageHeader({ title: exam.name, backHref: SHELL_ROUTES.myExams, hasTabBar: false });

  const selectTab = (next: DetailTab) => {
    setTab(next);
    // Shareable without a navigation: Next keeps useSearchParams in step with this.
    replaceUrlInPlace(examHref(exam.id, next));
  };

  const focusTab = (next: DetailTab) => {
    selectTab(next);
    tabRefs.current.get(next)?.focus();
  };

  // Two tabs: either arrow moves to the other one; Home and End go to the first and last.
  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const keys: Record<string, DetailTab> = {
      ArrowRight: tab === 'overview' ? 'subjects' : 'overview',
      ArrowLeft: tab === 'overview' ? 'subjects' : 'overview',
      Home: 'overview',
      End: 'subjects',
    };
    const next = keys[event.key];
    if (!next) return;
    event.preventDefault();
    focusTab(next);
  };

  const save = (subjects: readonly string[], weakAreas: readonly string[]) =>
    saveSubjects.mutate(
      { subjects, weakAreas },
      {
        onSuccess: () =>
          notify.success({
            id: 'exam-subjects-saved',
            title: tToast('savedTitle'),
            description: tToast('savedBody', { exam: exam.name }),
            dismissLabel: tToast('dismiss'),
          }),
      },
    );

  const tabLabel: Record<DetailTab, string> = {
    overview: t('overview'),
    subjects: t('subjectsTab'),
  };

  return (
    <div className="@container/exam flex flex-1 flex-col gap-4 md:gap-6">
      <nav aria-label={t('breadcrumb')} className="hidden md:block">
        <ol className="flex items-center gap-2 text-body-md font-medium">
          <li>
            <Link
              href={SHELL_ROUTES.myExams}
              className="rounded-sm text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
            >
              {tExams('title')}
            </Link>
          </li>
          <li aria-hidden>
            <ShellIcon name="chev-right" size={16} className="text-icon" />
          </li>
          <li aria-current="page" className="text-fg-secondary">
            {exam.name}
          </li>
        </ol>
      </nav>

      <section
        aria-labelledby={`${idBase}-title`}
        className="flex animate-enter flex-col gap-4 md:gap-0 md:rounded-xl md:border md:border-line md:bg-surface"
      >
        {/* Phones: the header is its own card and the tabs sit under it. */}
        <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4 md:flex-row md:items-center md:gap-5 md:rounded-none md:border-0 md:bg-transparent md:px-6 md:py-5">
          <div className="flex min-w-0 flex-1 items-start gap-3 md:items-center md:gap-5">
            <span
              aria-hidden
              className="grid size-14 shrink-0 place-items-center rounded-lg bg-brand-soft text-icon-brand"
            >
              <ShellIcon name="book" size={26} />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h1 id={`${idBase}-title`} className="text-h3 font-semibold text-fg md:text-h2">
                {exam.name}
              </h1>
              <p className="hidden text-body-sm text-fg-secondary md:block">{exam.countryName}</p>
              <ExamDates exam={exam} now={now} className="hidden md:flex md:gap-x-5">
                {/* Sessions aren't connected yet. */}
                <ExamFact icon="video">{t('sessionsCount', { count: 0 })}</ExamFact>
              </ExamDates>
            </div>
          </div>
          <PhoneFacts exam={exam} now={now} />
          <BookSession />
        </div>

        {/* Tabs: underlined on tablet and desktop, a segmented control on phones. */}
        <div
          role="tablist"
          aria-label={t('tabsLabel')}
          className={cn(
            'grid grid-cols-2 gap-1 rounded-lg bg-subtle p-1',
            'md:flex md:gap-6 md:rounded-none md:border-t md:border-line md:bg-transparent md:p-0 md:px-6',
          )}
        >
          {DETAIL_TABS.map((id) => {
            const isSelected = tab === id;
            return (
              <button
                key={id}
                ref={(node) => {
                  if (node) tabRefs.current.set(id, node);
                }}
                type="button"
                role="tab"
                id={`${idBase}-tab-${id}`}
                aria-selected={isSelected}
                aria-label={id === 'subjects' ? tabLabel[id] : undefined}
                aria-controls={`${idBase}-panel-${id}`}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => selectTab(id)}
                onKeyDown={onTabKeyDown}
                className={cn(
                  'relative cursor-pointer rounded-md py-2 text-body-md font-medium transition-[color,background-color,box-shadow] duration-200 ease-out',
                  'focus-visible:shadow-focus focus-visible:outline-none',
                  'md:rounded-none md:pt-3 md:pb-2.5',
                  isSelected
                    ? 'bg-surface text-fg shadow-elevation-xs md:bg-transparent md:text-link md:shadow-none'
                    : 'text-fg-secondary hover:text-fg',
                )}
              >
                {id === 'subjects' ? (
                  <>
                    {/* Phones show the short label; the tab is always named in full. */}
                    <span aria-hidden className="md:hidden">
                      {t('subjectsTabShort')}
                    </span>
                    <span aria-hidden className="hidden md:inline">
                      {tabLabel[id]}
                    </span>
                  </>
                ) : (
                  tabLabel[id]
                )}
                <span
                  aria-hidden
                  className={cn(
                    'absolute inset-x-0 bottom-0 hidden h-0.5 bg-action-primary transition-[scale,opacity] duration-200 ease-out md:block',
                    isSelected ? 'scale-x-100 opacity-100' : 'scale-x-50 opacity-0',
                  )}
                />
              </button>
            );
          })}
        </div>
      </section>

      <div
        role="tabpanel"
        id={`${idBase}-panel-overview`}
        aria-labelledby={`${idBase}-tab-overview`}
        hidden={tab !== 'overview'}
        tabIndex={0}
        className="animate-fade-in"
      >
        <ExamOverview exam={exam} now={now} onOpenSubjects={() => focusTab('subjects')} />
      </div>
      {/* Kept mounted while hidden, so edits in progress survive a look at the overview. */}
      <div
        role="tabpanel"
        id={`${idBase}-panel-subjects`}
        aria-labelledby={`${idBase}-tab-subjects`}
        hidden={tab !== 'subjects'}
        tabIndex={0}
        className="animate-fade-in"
      >
        <SubjectsEditor
          exam={exam}
          isSaving={saveSubjects.isPending}
          error={saveSubjects.isError ? problem(saveSubjects.error) : null}
          onSave={save}
        />
      </div>
    </div>
  );
}

/** Phones: "United Kingdom · 15 Sep 2027 · 293 days to go" under the title. */
function PhoneFacts({ exam, now }: { exam: MyExam; now: Date }) {
  const t = useTranslations('Exams.detail');
  const tExams = useTranslations('Exams');
  const scheduleLabel = useScheduleLabel();
  const schedule = examSchedule(exam, now);
  const date = scheduleLabel(exam, now, tExams('noExamDate'));
  return (
    <p className="text-body-sm text-fg-secondary md:hidden">
      {schedule.kind === 'day'
        ? t('phoneFacts', {
            country: exam.countryName,
            date,
            days: daysUntil(schedule.date, now),
          })
        : t('phoneFactsNoDay', { country: exam.countryName, date })}
    </p>
  );
}

/** Book a session (primary). Locked, with the reason, until the email is verified. */
function BookSession() {
  const t = useTranslations('Exams.detail');
  const noteId = useId();
  const canBook = useSessionStore((state) => state.session?.candidate.emailVerified ?? true);
  const className = cn(buttonVariants({ size: 'md' }), 'h-12 w-full md:h-10 md:w-auto');

  if (canBook) {
    return (
      <Link href={SHELL_ROUTES.calendar} className={className}>
        <ShellIcon name="calendar" size={18} />
        {t('bookSession')}
      </Link>
    );
  }
  return (
    <>
      <button type="button" disabled aria-describedby={noteId} className={className}>
        <ShellIcon name="calendar" size={18} />
        {t('bookSession')}
      </button>
      <span id={noteId} className="sr-only">
        {t('bookLocked')}
      </span>
    </>
  );
}
