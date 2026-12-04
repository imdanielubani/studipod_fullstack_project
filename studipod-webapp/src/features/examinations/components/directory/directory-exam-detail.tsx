'use client';

import Link from 'next/link';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useId, useRef, useState, type ReactNode } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { formatExamDate } from '@/features/dashboard/lib/format';
import { countryName } from '@/features/onboarding/components/exam/exam-format';
import { Flag } from '@/features/onboarding/components/location/flag';
import { cn } from '@/lib/utilities/cn';

import type { DirectoryExam } from '../../lib/directory-exams';
import { useMyExamIds } from '../../lib/my-exam-ids';
import { findSampleExam } from '../../lib/sample-exams';
import { RemoveExamDialog } from '../remove-exam-dialog';
import { InMyExamsChip } from './directory-card';

const CARD = 'rounded-2xl border border-line bg-surface';

type Stat = { value: string; label: string };

/**
 * An exam's page in the directory (design "Primary FRCA (not added)" / "Final FRCA (in My
 * exams)"). Not added: candidate numbers and the usual exam months, and Add to My exams —
 * partners can only be found for exams in My exams. Added: the candidate's exam day and
 * partners, Find partners, and Remove from My exams (never for the last exam).
 */
export function DirectoryExamDetail({ exam }: { exam: DirectoryExam }) {
  const t = useTranslations('ExamDirectory');
  const format = useFormatter();
  const locale = useLocale();
  const myExamIds = useMyExamIds((state) => state.ids);
  const addToMyExams = useMyExamIds((state) => state.add);
  const removeFromMyExams = useMyExamIds((state) => state.remove);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const goToMyExamsRef = useRef<HTMLAnchorElement>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const focusAfterClose = useRef<HTMLElement | null>(null);

  usePhonePageHeader({
    title: exam.name,
    backHref: SHELL_ROUTES.examDirectory,
    hasTabBar: true,
  });

  const isInMyExams = myExamIds.includes(exam.id);
  const canRemove = isInMyExams && myExamIds.length > 1;
  // The candidate's own plan for the exam, where the sample account has one.
  const myExam = findSampleExam(exam.id);
  const partnerCount = myExam?.partners.length ?? 0;

  const toast = (title: string, description: string) =>
    notify.success({
      id: 'directory-detail',
      title,
      description,
      dismissLabel: t('toast.dismiss'),
    });

  const add = () => {
    addToMyExams(exam.id);
    toast(t('toast.addedTitle'), t('toast.addedBody', { exam: exam.name }));
    // Add gives way to "In My exams": keep focus on the next step, Go to My exams.
    requestAnimationFrame(() => goToMyExamsRef.current?.focus());
  };

  const confirmRemove = () => {
    removeFromMyExams(exam.id);
    setIsRemoving(false);
    focusAfterClose.current = headingRef.current;
    toast(t('toast.removedTitle'), t('toast.removedBody', { exam: exam.name }));
  };

  const cancelRemove = () => {
    setIsRemoving(false);
    focusAfterClose.current = document.querySelector<HTMLElement>('[data-remove-exam]');
  };

  const stats: Stat[] = isInMyExams
    ? [
        { value: format.number(exam.preparing), label: t('detail.stats.preparing') },
        {
          value: myExam ? formatExamDate(myExam.date) : t('detail.stats.examDayNotSet'),
          label: t('detail.stats.examDay'),
        },
        { value: format.number(partnerCount), label: t('detail.stats.partners') },
      ]
    : [
        { value: format.number(exam.preparing), label: t('detail.stats.preparing') },
        { value: format.number(exam.inTimezone), label: t('detail.stats.inTimezone') },
        { value: exam.usualMonths.join(' · '), label: t('detail.stats.usualMonths') },
      ];

  const addButton = (className?: string) => (
    <Button size="md" onClick={add} className={cn('h-11 md:h-10', className)}>
      <ShellIcon name="plus" size={16} />
      {t('detail.add')}
    </Button>
  );

  return (
    <div className="@container/dexam flex flex-col gap-4 md:gap-5">
      <Link
        href={SHELL_ROUTES.examDirectory}
        className="hidden w-fit items-center gap-1 rounded-sm text-body-md font-medium text-link underline-offset-4 hover:underline focus-visible:shadow-focus focus-visible:outline-none md:inline-flex"
      >
        <ShellIcon name="chev-left" size={16} />
        {t('detail.back')}
      </Link>

      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <span
            aria-hidden
            className="hidden size-14 shrink-0 place-items-center rounded-xl bg-brand-soft text-icon-brand md:grid"
          >
            <ShellIcon name="book" size={24} />
          </span>
          <div className="flex min-w-0 flex-col gap-1.5">
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="text-h1 font-bold text-fg focus:outline-none"
            >
              {exam.name}
            </h1>
            <p className="flex items-center gap-2 text-body-md text-fg-secondary">
              <Flag code={exam.country} />
              <span>
                {t('detail.source', {
                  organisation: exam.organisation,
                  country: countryName(exam.country, locale),
                })}
              </span>
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {isInMyExams ? (
            <>
              <InMyExamsChip label={t('detail.inMyExams')} className="text-body-md" />
              <Link
                ref={goToMyExamsRef}
                href={SHELL_ROUTES.myExams}
                className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'h-11 md:h-10')}
              >
                <ShellIcon name="book" size={16} />
                {t('detail.goToMyExams')}
              </Link>
            </>
          ) : (
            addButton('w-full md:w-auto')
          )}
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className={cn(
              CARD,
              'flex animate-fade-in flex-col-reverse justify-end gap-1 rounded-xl px-5 py-4',
            )}
          >
            <dt className="text-caption text-fg-secondary">{stat.label}</dt>
            <dd className="text-h4 font-semibold text-fg tabular-nums md:text-h3">{stat.value}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-col gap-4 md:gap-5 @min-[1000px]/dexam:flex-row @min-[1000px]/dexam:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-5">
          <Section title={t('detail.about')}>
            <p className="text-body-md text-fg">{exam.about}</p>
          </Section>
          <Section title={t('detail.covers')}>
            <p className="text-body-sm text-fg-secondary">{t('detail.coversBody')}</p>
            <ul className="flex flex-wrap gap-2">
              {exam.covers.map((subject) => (
                <li
                  key={subject}
                  className="rounded-full bg-subtle px-3 py-1.5 text-body-sm text-fg"
                >
                  {subject}
                </li>
              ))}
            </ul>
          </Section>
        </div>

        <aside className="flex flex-col gap-4 md:gap-5 @min-[1000px]/dexam:w-[360px] @min-[1000px]/dexam:shrink-0">
          <Section title={t('detail.partners.title')}>
            <p className="text-body-sm text-fg-secondary">
              {isInMyExams
                ? t('detail.partners.added', {
                    preparing: exam.preparing,
                    exam: exam.name,
                    partners: partnerCount,
                  })
                : t('detail.partners.notAdded', {
                    preparing: exam.preparing,
                    exam: exam.name,
                    inTimezone: exam.inTimezone,
                  })}
            </p>
            {isInMyExams ? (
              <Link
                href={SHELL_ROUTES.partners}
                className={cn(buttonVariants({ size: 'md' }), 'h-11 w-full md:h-10')}
              >
                <ShellIcon name="search-user" size={16} />
                {t('detail.partners.find', { exam: exam.name })}
              </Link>
            ) : (
              <Button variant="secondary" size="md" onClick={add} className="h-11 w-full md:h-10">
                <ShellIcon name="plus" size={16} />
                {t('detail.add')}
              </Button>
            )}
          </Section>

          <div className="flex flex-col items-start gap-1 px-0.5">
            <Link
              href={SHELL_ROUTES.help}
              className="inline-flex min-h-11 items-center gap-2 rounded-sm text-body-sm text-fg-secondary underline-offset-4 hover:text-fg hover:underline focus-visible:shadow-focus focus-visible:outline-none md:min-h-8"
            >
              <ShellIcon name="alert" size={16} className="shrink-0" />
              {t('detail.report')}
            </Link>
            {canRemove ? (
              <button
                type="button"
                data-remove-exam
                onClick={() => setIsRemoving(true)}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-sm text-body-md font-medium text-danger-fg underline-offset-4 hover:underline focus-visible:shadow-focus focus-visible:outline-none md:min-h-8"
              >
                <ShellIcon name="trash" size={16} className="shrink-0 text-icon-danger" />
                {t('detail.remove')}
              </button>
            ) : null}
          </div>
        </aside>
      </div>

      <RemoveExamDialog
        open={isRemoving}
        examName={exam.name}
        onCancel={cancelRemove}
        onConfirm={confirmRemove}
        onClosed={() => {
          focusAfterClose.current?.focus();
          focusAfterClose.current = null;
        }}
      />
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(CARD, 'flex animate-enter flex-col gap-3 p-5 md:gap-4 md:p-6')}
    >
      <h2 id={titleId} className="text-h4 font-semibold text-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}
