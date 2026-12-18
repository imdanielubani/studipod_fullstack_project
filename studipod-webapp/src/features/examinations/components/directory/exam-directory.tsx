'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { countryName } from '@/features/onboarding/components/exam/exam-format';
import { useDebouncedValue } from '@/features/onboarding/components/profession/use-debounced-value';
import { Flag } from '@/features/onboarding/components/location/flag';
import { PRESELECTED_COUNTRY } from '@/features/onboarding/components/location/location-data';
import { replaceUrlInPlace } from '@/hooks/use-route-search-params';

import { MAX_QUERY_LENGTH, type ExamFilters } from '../../api';
import { useExamProblem } from '../../hooks/use-exam-problem';
import { useAddMyExam, useDirectory, useExamFilters, useRequestExam } from '../../hooks/use-exams';
import {
  ALL,
  defaultCategory,
  directoryQuery,
  directorySearch,
  resolveFilters,
  type DirectoryFilters,
  type DirectoryParams,
} from '../../lib/directory-filters';
import { RequestExamDialog } from '../request-exam-dialog';
import { DirectoryCard } from './directory-card';
import {
  DirectoryEmpty,
  DirectoryError,
  DirectoryGridSkeleton,
  DirectorySkeleton,
} from './directory-states';
import { FilterMenu, type FilterOption } from './filter-menu';

/** How long typing must pause before the new count is read out. */
const ANNOUNCE_DELAY_MS = 600;
/** How long typing must pause before the directory is searched. */
const SEARCH_DELAY_MS = 250;

const GRID =
  'grid grid-cols-1 gap-4 @min-[560px]/dir:grid-cols-2 @min-[960px]/dir:grid-cols-3 md:gap-5';

/**
 * Exam directory (design 13B): every exam StudiPod lists, filtered by category (starting on
 * the candidate's field) and country, with a search. Candidates add exams to My exams or
 * request a missing one; they can't create or edit exams. The filters come first: they say
 * which categories and countries exist, and where the category starts.
 */
export function ExamDirectory({ params }: { params: DirectoryParams }) {
  const t = useTranslations('ExamDirectory');
  const filters = useExamFilters();

  usePhonePageHeader({ title: t('title'), backHref: SHELL_ROUTES.home, hasTabBar: true });

  if (filters.isPending) return <DirectorySkeleton />;
  if (filters.isError) {
    return (
      <div className="flex flex-col gap-4 md:gap-5">
        <h1 className="sr-only text-h1 font-bold text-fg md:not-sr-only">{t('title')}</h1>
        <DirectoryError onRetry={() => void filters.refetch()} />
      </div>
    );
  }
  return <DirectoryBrowser options={filters.data} initial={resolveFilters(params, filters.data)} />;
}

type DirectoryBrowserProps = {
  options: ExamFilters;
  initial: DirectoryFilters;
};

type AddProblem = { exam: string; message: string };

function DirectoryBrowser({ options, initial }: DirectoryBrowserProps) {
  const t = useTranslations('ExamDirectory');
  const locale = useLocale();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const startCategory = defaultCategory(options);

  const [filters, setFilters] = useState<DirectoryFilters>(initial);
  const [isRequestOpen, setIsRequestOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [addProblem, setAddProblem] = useState<AddProblem | null>(null);

  const searched = useDebouncedValue(filters.query, SEARCH_DELAY_MS);
  const directory = useDirectory(directoryQuery({ ...filters, query: searched }));
  const addExam = useAddMyExam();
  const requestExam = useRequestExam();
  const problem = useExamProblem();

  const updateFilters = (patch: Partial<DirectoryFilters>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    // The filters live in the URL (shareable, survive a reload) without a navigation.
    replaceUrlInPlace(`${SHELL_ROUTES.examDirectory}${directorySearch(next, startCategory)}`);
  };

  const add = (id: string, name: string) => {
    setAddProblem(null);
    addExam.mutate(id, {
      onSuccess: () => {
        notify.success({
          id: 'directory-added',
          title: t('toast.addedTitle'),
          description: t('toast.addedBody', { exam: name }),
          dismissLabel: t('toast.dismiss'),
        });
        // The Add button gives way to the "In My exams" pill: keep focus in the same card.
        requestAnimationFrame(() =>
          document.querySelector<HTMLElement>(`[data-directory-details="${id}"]`)?.focus(),
        );
      },
      onError: (error) => setAddProblem({ exam: name, message: problem(error) }),
    });
  };

  const retry = () => {
    void directory.refetch();
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  const exams = directory.data ?? [];
  const query = searched.trim();
  const categoryLabel =
    filters.category === ALL
      ? t('categories.all')
      : (options.categories.find((option) => option.id === filters.category)?.label ?? '');

  const countLabel = (() => {
    if (directory.isPending) return t('count.loading');
    if (query) {
      return exams.length > 0
        ? t('count.results', { count: exams.length, query })
        : t('count.noResults', { query });
    }
    return filters.category === ALL
      ? t('count.all', { count: exams.length })
      : t('count.category', { count: exams.length, category: categoryLabel });
  })();

  useEffect(() => {
    const timer = window.setTimeout(() => setAnnouncement(countLabel), ANNOUNCE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [countLabel]);

  const categoryOptions: FilterOption<string>[] = [
    { value: ALL, label: t('categories.all') },
    ...options.categories.map(({ id, label }) => ({ value: id, label })),
  ];
  const countryOptions: FilterOption<string>[] = [
    { value: ALL, label: t('countries.all') },
    ...options.countries.map(({ code }) => ({
      value: code,
      label: countryName(code, locale),
      leading: <Flag code={code} />,
    })),
  ];

  const openRequest = () => setIsRequestOpen(true);
  const isDefault = directorySearch(filters, startCategory) === '';
  const clearFilters = () => updateFilters({ query: '', category: startCategory, country: ALL });

  const content = (() => {
    if (directory.isError) return <DirectoryError onRetry={retry} />;
    if (directory.isPending) return <DirectoryGridSkeleton />;
    if (exams.length === 0) {
      return (
        <DirectoryEmpty
          query={query}
          categoryLabel={filters.category !== ALL && filters.country === ALL ? categoryLabel : null}
          onRequest={openRequest}
          onClear={isDefault ? undefined : clearFilters}
        />
      );
    }
    return (
      <ul
        aria-label={t('listLabel')}
        aria-busy={directory.isPlaceholderData}
        className={`${GRID} enter-stagger transition-opacity duration-200 ease-out ${
          directory.isPlaceholderData ? 'opacity-60' : ''
        }`}
      >
        {exams.map((entry) => (
          <DirectoryCard
            key={entry.id}
            exam={entry}
            isAdding={addExam.isPending && addExam.variables === entry.id}
            onAdd={() => add(entry.id, entry.name)}
          />
        ))}
      </ul>
    );
  })();

  return (
    <div className="@container/dir flex flex-col gap-4 md:gap-5">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1.5">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="sr-only text-h1 font-bold text-fg focus:outline-none md:not-sr-only"
          >
            {t('title')}
          </h1>
          <p className="hidden text-body-md text-fg-secondary md:block">{t('subtitle')}</p>
        </div>
        <Button
          variant="secondary"
          size="md"
          onClick={openRequest}
          className="hidden h-10 shrink-0 md:inline-flex"
        >
          <ShellIcon name="plus" size={16} />
          {t('request')}
        </Button>
      </header>

      <div
        role="search"
        aria-label={t('filters.label')}
        className="flex flex-col gap-3 md:flex-row"
      >
        <label className="flex h-11 items-center gap-2 rounded-[10px] border border-line bg-surface px-3.5 transition-[border-color,box-shadow] duration-150 ease-out focus-within:border-focus focus-within:shadow-focus md:h-10 md:flex-1">
          <ShellIcon name="search" size={18} className="shrink-0 text-icon-strong" />
          <span className="sr-only">{t('search.label')}</span>
          <input
            type="search"
            value={filters.query}
            maxLength={MAX_QUERY_LENGTH}
            onChange={(event) => updateFilters({ query: event.target.value })}
            placeholder={t('search.placeholder')}
            enterKeyHint="search"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-body-md text-fg outline-none placeholder:text-fg-tertiary"
          />
        </label>
        <div className="flex gap-3">
          <FilterMenu
            prefix={t('filters.category')}
            menuLabel={t('filters.categoryMenu')}
            options={categoryOptions}
            value={filters.category}
            onChange={(category) => updateFilters({ category })}
            className="flex-1 md:flex-none"
          />
          <FilterMenu
            prefix={t('filters.country')}
            menuLabel={t('filters.countryMenu')}
            options={countryOptions}
            value={filters.country}
            onChange={(country) => updateFilters({ country })}
            align="end"
            className="flex-1 md:flex-none"
          />
        </div>
      </div>

      <p className="hidden items-center gap-2.5 rounded-xl bg-brand-soft px-4 py-3 text-body-sm text-fg md:flex">
        <ShellIcon name="info" size={18} className="shrink-0 text-icon-brand" />
        {t('notice')}
      </p>

      {addProblem ? (
        <Alert
          tone="danger"
          title={t('addError.title', { exam: addProblem.exam })}
          className="animate-fade-in"
        >
          {addProblem.message}
        </Alert>
      ) : null}

      {directory.isError ? null : (
        <p className="text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase">
          {countLabel}
        </p>
      )}
      {/* Screen readers hear the count once typing pauses, not on every keystroke. */}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {content}

      {directory.isSuccess && exams.length > 0 ? (
        <p className="text-center text-body-sm text-fg-secondary md:hidden">
          {t('phoneRequest.prompt')}{' '}
          <button
            type="button"
            onClick={openRequest}
            className="inline-flex h-11 cursor-pointer items-center font-medium text-link"
          >
            {t('phoneRequest.action')}
          </button>
        </p>
      ) : null}

      <RequestExamDialog
        open={isRequestOpen}
        onClose={() => setIsRequestOpen(false)}
        categories={options.categories}
        initialCategory={
          filters.category !== ALL ? filters.category : (options.defaultCategory ?? undefined)
        }
        country={
          filters.country !== ALL ? filters.country : (options.homeCountry ?? PRESELECTED_COUNTRY)
        }
        initialName={filters.query}
        onSend={async (request) => {
          await requestExam.mutateAsync(request);
        }}
      />
    </div>
  );
}
