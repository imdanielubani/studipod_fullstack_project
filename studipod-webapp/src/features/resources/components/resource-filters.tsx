'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { LongSelectField } from '@/components/ui/long-select-field';
import { SelectField } from '@/components/ui/select-field';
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

export type LibraryFilters = {
  search: string;
  examId: string;
  categoryId: string;
  type: ResourceKind | '';
  source: ResourceSource | '';
  sort: ResourceSort;
};

/** The library opens on every resource, newest first. */
export const DEFAULT_FILTERS: LibraryFilters = {
  search: '',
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

/** Nothing changed from how the library opens: no search or filters, newest first. */
export const isDefaultView = (filters: LibraryFilters) =>
  !hasNarrowing(filters) && filters.sort === DEFAULT_FILTERS.sort;

/** The "any" row in each menu (a menu row needs a value; the filters keep ''). */
const ANY = 'any';
const fromMenu = (value: string) => (value === ANY ? '' : value);

/**
 * A full-width search, then Exam, Category, Type, From and Sort by in the menus Find
 * partners uses: one row on desktop, three across on tablets, two or one on phones. Exam
 * gets a search once its list is long. Choosing a category narrows the exams and clears an
 * exam outside it. Clear filters shows once anything is set.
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
  const allExams = options?.exams ?? [];
  const categories = options?.categories ?? [];
  const exams = allExams.filter(
    (exam) => !filters.categoryId || exam.categoryId === filters.categoryId,
  );

  const changeCategory = (categoryId: string) => {
    const exam = allExams.find((item) => item.id === filters.examId);
    const isExamOutside = Boolean(categoryId && exam && exam.categoryId !== categoryId);
    onChange(isExamOutside ? { categoryId, examId: '' } : { categoryId });
  };

  const menu = { closeLabel: t('close'), isCentredOnPhone: true, className: 'min-w-0' } as const;

  return (
    <div role="group" aria-label={t('label')} className="flex flex-col gap-3 md:gap-4">
      <div className="relative w-full min-w-0">
        <label htmlFor={searchId} className="sr-only">
          {t('searchLabel')}
        </label>
        <ShellIcon
          name="search"
          size={18}
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-icon"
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
            'h-12 w-full rounded-md border border-line bg-surface pr-3 pl-10 text-body-md text-fg outline-none placeholder:text-fg-tertiary md:h-11',
            'transition-[border-color,box-shadow] duration-150 ease-out hover:border-line-strong focus:border-focus focus:shadow-focus',
          )}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 md:grid-cols-3 md:gap-4 xl:grid-cols-5">
        <LongSelectField
          {...menu}
          label={t('exam')}
          placeholder={t('anyExam')}
          sheetTitle={t('examSheet')}
          searchPlaceholder={t('examSearch')}
          moreLabel={(count) => t('examMore', { count })}
          renderNoResults={(query) => (
            <p className="px-3 py-4 text-body-sm text-fg-secondary">
              {t('examNoResults', { query: query.trim() })}
            </p>
          )}
          pinned={[{ value: ANY, label: t('anyExam') }]}
          options={exams.map((exam) => ({ value: exam.id, label: exam.name }))}
          value={filters.examId || ANY}
          onChange={(value) => onChange({ examId: fromMenu(value) })}
        />
        <SelectField
          {...menu}
          label={t('category')}
          placeholder={t('anyCategory')}
          sheetTitle={t('categorySheet')}
          options={[
            { value: ANY, label: t('anyCategory') },
            ...categories.map((category) => ({ value: category.id, label: category.name })),
          ]}
          value={filters.categoryId || ANY}
          onChange={(value) => changeCategory(fromMenu(value))}
        />
        <SelectField
          {...menu}
          label={t('type')}
          placeholder={t('anyType')}
          sheetTitle={t('typeSheet')}
          options={[
            { value: ANY, label: t('anyType') },
            ...RESOURCE_KINDS.map((kind) => ({ value: kind, label: kinds(kind) })),
          ]}
          value={filters.type || ANY}
          onChange={(value) => onChange({ type: fromMenu(value) as ResourceKind | '' })}
        />
        <SelectField
          {...menu}
          label={t('source')}
          placeholder={t('anySource')}
          sheetTitle={t('sourceSheet')}
          options={[
            { value: ANY, label: t('anySource') },
            ...RESOURCE_SOURCES.map((source) => ({
              value: source,
              label: t(`sources.${source}`),
            })),
          ]}
          value={filters.source || ANY}
          onChange={(value) => onChange({ source: fromMenu(value) as ResourceSource | '' })}
        />
        <SelectField
          {...menu}
          label={t('sort')}
          placeholder={t(`sorts.${DEFAULT_FILTERS.sort}`)}
          sheetTitle={t('sortSheet')}
          options={RESOURCE_SORTS.map((sort) => ({ value: sort, label: t(`sorts.${sort}`) }))}
          value={filters.sort}
          onChange={(value) => onChange({ sort: value as ResourceSort })}
        />
      </div>

      {isDefaultView(filters) ? null : (
        <button
          type="button"
          onClick={() => onChange(DEFAULT_FILTERS)}
          className={cn(
            '-my-1 min-h-11 cursor-pointer self-start rounded-md px-1 text-body-sm font-medium text-link underline-offset-4 hover:underline md:min-h-8 md:self-end',
            'focus-visible:shadow-focus focus-visible:outline-none',
          )}
        >
          {t('clear')}
        </button>
      )}
    </div>
  );
}
