'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useId } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { countryName } from '@/features/onboarding/components/exam/exam-format';
import { Flag } from '@/features/onboarding/components/location/flag';
import { cn } from '@/lib/utilities/cn';

import type { DirectoryExam } from '../../api/contract';
import { directoryExamHref } from '../../lib/directory-filters';

type DirectoryCardProps = {
  exam: DirectoryExam;
  /** Adding it is under way: the button waits. */
  isAdding: boolean;
  onAdd: () => void;
};

/** The blue "In My exams" pill, shared by the card and the detail header. */
export function InMyExamsChip({ label, className }: { label: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 animate-pop items-center gap-1.5 rounded-full bg-brand-soft px-3 py-2 text-caption font-medium text-link',
        className,
      )}
    >
      <ShellIcon name="check" size={14} />
      {label}
    </span>
  );
}

/**
 * One exam in the grid (design "Exam/…"): book badge and flag, name, the exam body, a
 * one-line summary and how many candidates are preparing, then Add to My exams (or the
 * In My exams pill) and View details. The body and summary keep two lines' height so the
 * footers line up across a row.
 */
export function DirectoryCard({ exam, isAdding, onAdd }: DirectoryCardProps) {
  const t = useTranslations('ExamDirectory.card');
  const locale = useLocale();
  const nameId = useId();

  return (
    <li
      aria-labelledby={nameId}
      data-directory-exam={exam.id}
      className={cn(
        'flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5',
        'transition-[border-color,box-shadow] duration-200 ease-out hover:border-line-strong hover:shadow-elevation-xs',
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <span
          aria-hidden
          className="grid size-[34px] place-items-center rounded-[10px] bg-brand-soft text-icon-brand"
        >
          <ShellIcon name="book" size={18} />
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-caption text-fg-secondary">
          <Flag code={exam.countryCode} />
          <span className="truncate">{countryName(exam.countryCode, locale)}</span>
        </span>
      </div>

      <h2 id={nameId} className="text-h4 font-semibold text-fg">
        {exam.name}
      </h2>
      <p className="line-clamp-2 min-h-9 text-body-sm text-fg-secondary">{exam.organisation}</p>
      <p className="line-clamp-2 min-h-9 text-body-sm text-fg">{exam.summary}</p>

      <p className="flex items-center gap-1.5 text-caption text-fg-tertiary">
        <ShellIcon name="groups" size={14} className="shrink-0" />
        {t('preparing', { count: exam.preparing })}
      </p>

      <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-2 pt-1">
        {exam.isInMyExams ? (
          <InMyExamsChip label={t('inMyExams')} />
        ) : (
          <button
            type="button"
            onClick={onAdd}
            disabled={isAdding}
            aria-busy={isAdding}
            aria-label={t('addLabel', { exam: exam.name })}
            className={cn(
              'inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-[10px] bg-action-primary px-3.5 text-caption font-medium text-on-brand disabled:cursor-wait disabled:opacity-70 md:h-[34px]',
              'hover:bg-action-primary-hover transition-[background-color,transform] duration-150 ease-out active:scale-[0.97]',
              'focus-visible:shadow-focus focus-visible:outline-none',
            )}
          >
            <ShellIcon name="plus" size={14} />
            {t('add')}
          </button>
        )}
        <Link
          href={directoryExamHref(exam.id)}
          aria-label={t('detailsLabel', { exam: exam.name })}
          data-directory-details={exam.id}
          className="inline-flex h-11 items-center rounded-md px-1.5 text-caption font-medium text-link underline-offset-4 hover:underline focus-visible:shadow-focus focus-visible:outline-none md:h-[34px]"
        >
          {t('details')}
        </Link>
      </div>
    </li>
  );
}
