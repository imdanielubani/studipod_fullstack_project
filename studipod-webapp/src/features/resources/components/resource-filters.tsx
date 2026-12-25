'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import {
  RESOURCE_KINDS,
  RESOURCE_SORTS,
  RESOURCE_SOURCES,
  type ResourceKind,
  type ResourceOptions,
  type ResourceSort,
  type ResourceSource,
} from '../api';
import { SelectBox } from './resource-bits';

export type LibraryFilters = {
  search: string;
  myExams: boolean;
  examId: string;
  categoryId: string;
  type: ResourceKind | '';
  source: ResourceSource | '';
  sort: ResourceSort;
};

/** "My exams" starts selected. */
export const DEFAULT_FILTERS: LibraryFilters = {
  search: '',
  myExams: true,
  examId: '',
  categoryId: '',
  type: '',
  source: '',
  sort: 'newest',
};

export const hasNarrowing = (filters: LibraryFilters) =>
  Boolean(
    filters.search.trim() || filters.examId || filters.categoryId || filters.type || filters.source,
  );

/**
 * Search, the My exams shortcut, exam, category, type, who added it, and the order. Phones
 * stack them; tablets and desktops lay them out in a row.
 */
export function ResourceFilters({
  filters,
  options,
  onChange,
}: {
  filters: LibraryFilters;
  options: ResourceOptions | undefined;
  onChange: (change: Partial<LibraryFilters>) => void;
}) {
  const t = useTranslations('Resources.filters');
  const kinds = useTranslations('Resources.kinds');
  const searchId = useId();
  const exams = (options?.exams ?? []).filter(
    (exam) => !filters.categoryId || exam.categoryId === filters.categoryId,
  );
  return (
    <div role="group" aria-label={t('label')} className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative w-full md:max-w-[360px] md:flex-1">
          <label htmlFor={searchId} className="sr-only">
            {t('searchLabel')}
          </label>
          <ShellIcon
            name="search"
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-icon-strong"
          />
          <input
            id={searchId}
            type="search"
            value={filters.search}
            onChange={(event) => onChange({ search: event.target.value })}
            placeholder={t('searchPlaceholder')}
            autoComplete="off"
            enterKeyHint="search"
            className={cn(
              'h-11 w-full rounded-md border border-line bg-surface pr-3 pl-9 text-body-sm text-fg outline-none placeholder:text-fg-tertiary md:h-9',
              'transition-[border-color,box-shadow] duration-150 ease-out focus:border-focus focus:shadow-focus',
            )}
          />
        </div>
        <button
          type="button"
          aria-pressed={filters.myExams}
          onClick={() => onChange({ myExams: !filters.myExams })}
          className={cn(
            'inline-flex h-11 shrink-0 cursor-pointer items-center gap-1 self-start rounded-full border px-4 text-body-md font-medium whitespace-nowrap md:h-9 md:self-auto md:rounded-md md:px-3',
            'transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.97]',
            'focus-visible:shadow-focus focus-visible:outline-none',
            filters.myExams
              ? 'border-focus bg-brand-soft text-fg'
              : 'border-line-strong bg-surface text-fg-secondary hover:bg-subtle',
          )}
        >
          {filters.myExams ? (
            <ShellIcon name="check" size={14} className="animate-pop text-link" />
          ) : null}
          {t('myExams')}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        <SelectBox
          label={t('category')}
          value={filters.categoryId}
          onChange={(value) => onChange({ categoryId: value, examId: '' })}
        >
          <option value="">{t('anyCategory')}</option>
          {(options?.categories ?? []).map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </SelectBox>
        <SelectBox
          label={t('exam')}
          value={filters.examId}
          onChange={(value) => onChange({ examId: value })}
        >
          <option value="">{t('anyExam')}</option>
          {exams.map((exam) => (
            <option key={exam.id} value={exam.id}>
              {exam.name}
            </option>
          ))}
        </SelectBox>
        <SelectBox
          label={t('type')}
          value={filters.type}
          onChange={(value) => onChange({ type: value as ResourceKind | '' })}
        >
          <option value="">{t('anyType')}</option>
          {RESOURCE_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {kinds(kind)}
            </option>
          ))}
        </SelectBox>
        <SelectBox
          label={t('source')}
          value={filters.source}
          onChange={(value) => onChange({ source: value as ResourceSource | '' })}
        >
          <option value="">{t('anySource')}</option>
          {RESOURCE_SOURCES.map((source) => (
            <option key={source} value={source}>
              {t(`sources.${source}`)}
            </option>
          ))}
        </SelectBox>
        <SelectBox
          label={t('sort')}
          value={filters.sort}
          onChange={(value) => onChange({ sort: value as ResourceSort })}
        >
          {RESOURCE_SORTS.map((sort) => (
            <option key={sort} value={sort}>
              {t(`sorts.${sort}`)}
            </option>
          ))}
        </SelectBox>
      </div>
    </div>
  );
}
