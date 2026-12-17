'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { examHref } from '../lib/routes';
import type { MyExam } from '../api';
import { ExamActions } from './exam-actions';
import { ExamDates } from './exam-dates';

type ExamCardProps = {
  /**
   * The primary exam (the onboarding exam, first in the list) has a brand border, a blue book
   * and a "Primary exam" badge: people sharing it are listed first in Find partners.
   */
  exam: MyExam;
  /** Added from the Exam directory since the page loaded: a "New" badge. */
  isNew: boolean;
  canRemove: boolean;
  now: Date;
  onRemove: (exam: MyExam) => void;
};

/**
 * One exam in the list (design "Exam/…"). It lays out by the list's width:
 * - wide (880px+): book, name and dates, three stats, Open and More in one row;
 * - tablet: the stats move under the title;
 * - phones: More sits top-right, the stats are a grey box, then the weak areas and a
 *   full-width Open.
 * Each piece renders once; flex order moves it between layouts.
 */
export function ExamCard({ exam, isNew, canRemove, now, onRemove }: ExamCardProps) {
  const isPrimary = exam.isPrimary;
  const t = useTranslations('Exams');
  const href = examHref(exam.id);
  const headingId = `exam-${exam.id}`;

  return (
    <li
      aria-labelledby={headingId}
      className={cn(
        'flex flex-wrap items-start gap-x-3 gap-y-4 rounded-xl bg-surface p-4 md:items-center md:gap-x-5 md:px-6 md:py-5',
        'transition-shadow duration-200 ease-out hover:shadow-elevation-sm',
        isPrimary ? 'border-[1.5px] border-line-brand' : 'border border-line',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'grid size-11 shrink-0 place-items-center rounded-lg md:size-14',
          isPrimary ? 'bg-brand-soft text-icon-brand' : 'bg-subtle text-icon-strong',
        )}
      >
        <ShellIcon name="book" size={22} className="md:size-[26px]" />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-2">
          <h2 id={headingId} className="min-w-0 truncate text-h4 font-semibold text-fg md:text-h3">
            {exam.name}
          </h2>
          {isPrimary ? (
            <span
              title={t('primaryHint')}
              data-exam-primary
              className="shrink-0 animate-fade-in rounded-full bg-brand-soft px-2 py-0.5 text-caption font-medium whitespace-nowrap text-link"
            >
              {t('primary')}
            </span>
          ) : null}
          {isNew ? (
            <span className="animate-pop rounded-full bg-brand-soft px-2 py-0.5 text-caption font-medium text-info-fg">
              {t('new')}
            </span>
          ) : null}
        </div>
        <p className="text-caption text-fg-secondary md:text-body-sm">{exam.countryName}</p>
        <ExamDates exam={exam} now={now} className="mt-1 md:mt-0" />
      </div>

      <ExamStats exam={exam} />

      <Link
        href={href}
        aria-label={t('openLabel', { exam: exam.name })}
        className={cn(
          buttonVariants({ variant: 'secondary', size: 'sm' }),
          'order-5 h-11 basis-full md:order-none md:h-8 md:basis-auto',
        )}
      >
        {t('open')}
      </Link>
      <ExamActions
        exam={exam}
        canRemove={canRemove}
        onRemove={() => onRemove(exam)}
        className="-mt-1 -mr-1 md:m-0"
      />

      {exam.weakAreas.length > 0 ? (
        <ul
          aria-label={t('weakAreasLabel', { exam: exam.name })}
          className="order-4 flex basis-full flex-wrap gap-2 md:hidden"
        >
          {exam.weakAreas.map((area) => (
            <li
              key={area}
              className="bg-brand-accent-soft max-w-full truncate rounded-full border border-brand-accent px-2 py-0.5 text-caption font-medium text-fg"
            >
              {area}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/**
 * Partners, sessions and weak areas: a grey box on phones, a plain row under the title on
 * tablets, and in line with the title once the list is 880px wide. Zero partners reads
 * quieter (there is nobody to practise with yet). Partners and sessions aren't connected
 * yet, so they read 0.
 */
function ExamStats({ exam }: { exam: MyExam }) {
  const t = useTranslations('Exams.stats');
  const items = [
    { id: 'partners', value: 0 },
    { id: 'sessions', value: 0 },
    { id: 'weakAreas', value: exam.weakAreas.length },
  ] as const;

  return (
    <dl
      aria-label={t('label', { exam: exam.name })}
      className={cn(
        'order-3 grid basis-full grid-cols-3 gap-2 rounded-lg bg-canvas p-3',
        'md:order-4 md:flex md:gap-8 md:bg-transparent md:p-0',
        '@min-[880px]/exams:order-none @min-[880px]/exams:basis-auto',
      )}
    >
      {items.map((item) => (
        <div
          key={item.id}
          className={cn(
            'flex flex-col-reverse gap-0.5 md:w-28',
            item.id === 'partners' && item.value === 0 ? 'text-fg-tertiary' : 'text-fg',
          )}
        >
          <dt className="text-caption text-fg-tertiary">{t(item.id, { count: item.value })}</dt>
          <dd className="text-h4 font-semibold tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
