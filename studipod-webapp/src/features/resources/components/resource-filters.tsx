'use client';

import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';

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

/** Nothing changed from how the library opens: My exams on, no search or filters, newest. */
export const isDefaultView = (filters: LibraryFilters) =>
  !filters.search.trim() &&
  filters.myExams === DEFAULT_FILTERS.myExams &&
  !filters.examId &&
  !filters.categoryId &&
  !filters.type &&
  !filters.source &&
  filters.sort === DEFAULT_FILTERS.sort;

export const hasNarrowing = (filters: LibraryFilters) =>
  Boolean(
    filters.search.trim() || filters.examId || filters.categoryId || filters.type || filters.source,
  );

/**
 * A "Label: Value" button over a native select, so phones get their own picker and
 * keyboards and screen readers get a plain labelled select.
 */
function FilterMenu({
  label,
  valueLabel,
  value,
  onChange,
  children,
}: {
  label: string;
  valueLabel: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  const t = useTranslations('Resources.filters');
  return (
    <div
      className={cn(
        'relative flex h-11 w-full min-w-0 items-center gap-2 rounded-md border border-line-strong bg-surface px-3 md:h-10 md:w-auto md:max-w-[240px] md:shrink-0',
        'transition-[border-color,box-shadow,background-color] duration-150 ease-out hover:bg-subtle',
        'focus-within:border-focus focus-within:shadow-focus',
      )}
    >
      <span aria-hidden className="shrink-0 text-body-sm text-fg-secondary">
        {t('menuLabel', { label })}
      </span>
      <span aria-hidden className="min-w-0 flex-1 truncate text-body-sm font-medium text-fg">
        {valueLabel}
      </span>
      <ShellIcon name="chev" size={16} className="text-icon" />
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 size-full cursor-pointer appearance-none rounded-md opacity-0 focus-visible:outline-none"
      >
        {children}
      </select>
    </div>
  );
}

/**
 * A full-width search with Exam and Category beside it (under it on phones), then the My
 * exams shortcut, Type, who added it and the order in the row below.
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
  const categories = options?.categories ?? [];
  const exams = (options?.exams ?? []).filter(
    (exam) => !filters.categoryId || exam.categoryId === filters.categoryId,
  );
  const examName = exams.find((exam) => exam.id === filters.examId)?.name;
  const categoryName = categories.find((category) => category.id === filters.categoryId)?.name;
  return (
    <div role="group" aria-label={t('label')} className="flex flex-col gap-3 md:gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative w-full min-w-0 md:flex-1">
          <label htmlFor={searchId} className="sr-only">
            {t('searchLabel')}
          </label>
          <ShellIcon
            name="search"
            size={18}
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
              'h-11 w-full rounded-md border border-line-strong bg-surface pr-3 pl-10 text-body-md text-fg outline-none placeholder:text-fg-tertiary md:h-10',
              'transition-[border-color,box-shadow] duration-150 ease-out focus:border-focus focus:shadow-focus',
            )}
          />
        </div>
        <FilterMenu
          label={t('exam')}
          valueLabel={examName ?? t('all')}
          value={filters.examId}
          onChange={(value) => onChange({ examId: value })}
        >
          <option value="">{t('anyExam')}</option>
          {exams.map((exam) => (
            <option key={exam.id} value={exam.id}>
              {exam.name}
            </option>
          ))}
        </FilterMenu>
        <FilterMenu
          label={t('category')}
          valueLabel={categoryName ?? t('all')}
          value={filters.categoryId}
          onChange={(value) => onChange({ categoryId: value, examId: '' })}
        >
          <option value="">{t('anyCategory')}</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </FilterMenu>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-[auto_repeat(3,minmax(0,200px))] md:items-end">
        <button
          type="button"
          aria-pressed={filters.myExams}
          onClick={() => onChange({ myExams: !filters.myExams })}
          className={cn(
            'col-span-2 inline-flex h-11 shrink-0 cursor-pointer items-center gap-1 justify-self-start rounded-full border px-4 text-body-md font-medium whitespace-nowrap md:col-span-1 md:h-9 md:rounded-md md:px-3',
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
          className="col-span-2 md:col-span-1"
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
