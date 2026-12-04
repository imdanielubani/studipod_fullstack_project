'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

/** How long typing must pause before the new count is read out. */
const ANNOUNCE_DELAY_MS = 600;

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { countryName } from '@/features/onboarding/components/exam/exam-format';
import { Flag } from '@/features/onboarding/components/location/flag';
import { PRESELECTED_COUNTRY } from '@/features/onboarding/components/location/location-data';

import {
  DIRECTORY_COUNTRIES,
  DEFAULT_CATEGORY,
  DIRECTORY_EXAMS,
  directorySearch,
  EXAM_CATEGORIES,
  filterDirectory,
  findDirectoryExam,
  MAX_QUERY_LENGTH,
  SAMPLE_ADDED_EXAM_ID,
  SAMPLE_MY_EXAM_IDS,
  type CategoryFilter,
  type CountryFilter,
  type DirectoryFilters,
  type DirectoryPreview,
} from '../../lib/directory-exams';
import { resetMyExamIds, useMyExamIds } from '../../lib/my-exam-ids';
import { DirectoryCard } from './directory-card';
import { DirectoryEmpty, DirectoryError, DirectoryGridSkeleton } from './directory-states';
import { FilterMenu, type FilterOption } from './filter-menu';
import { RequestExamDialog, type ExamRequest } from './request-exam-dialog';

type ExamDirectoryProps = {
  preview: DirectoryPreview;
  /** Filters from the URL, so a shared or reloaded link shows the same list. */
  initialFilters: DirectoryFilters;
};

const GRID =
  'grid grid-cols-1 gap-4 @min-[560px]/dir:grid-cols-2 @min-[960px]/dir:grid-cols-3 md:gap-5';

/**
 * Exam directory (design 13B): every exam StudiPod lists, filtered by category (starting on
 * the candidate's field) and country, with a search. Candidates add exams to My exams or
 * request a missing one; they can't create or edit exams. UI only, on sample data.
 */
export function ExamDirectory({ preview, initialFilters }: ExamDirectoryProps) {
  const t = useTranslations('ExamDirectory');
  const locale = useLocale();
  const myExamIds = useMyExamIds((state) => state.ids);
  const addToMyExams = useMyExamIds((state) => state.add);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const [status, setStatus] = useState<'ready' | 'loading' | 'error'>(() =>
    preview === 'loading' || preview === 'error' ? preview : 'ready',
  );
  const [filters, setFilters] = useState<DirectoryFilters>(initialFilters);
  const [isRequestOpen, setIsRequestOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  usePhonePageHeader({ title: t('title'), backHref: SHELL_ROUTES.home, hasTabBar: true });

  const confirmAdded = (exam: string) =>
    notify.success({
      id: 'directory-added',
      title: t('toast.addedTitle'),
      description: t('toast.addedBody', { exam }),
      dismissLabel: t('toast.dismiss'),
    });

  // Design "Added to My exams (toast)": Primary FRCA has just been added.
  useEffect(() => {
    if (preview !== 'added') return;
    resetMyExamIds([...SAMPLE_MY_EXAM_IDS, SAMPLE_ADDED_EXAM_ID]);
    const added = findDirectoryExam(SAMPLE_ADDED_EXAM_ID);
    if (added) confirmAdded(added.name);
    // Once, for the preview the page opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateFilters = (patch: Partial<DirectoryFilters>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    // The filters live in the URL (shareable, survive a reload) without a navigation.
    window.history.replaceState(null, '', `${SHELL_ROUTES.examDirectory}${directorySearch(next)}`);
  };

  const add = (id: string, name: string) => {
    addToMyExams(id);
    confirmAdded(name);
    // The Add button gives way to the "In My exams" pill: keep focus in the same card.
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-directory-details="${id}"]`)?.focus(),
    );
  };

  const retry = () => {
    setStatus('ready');
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  const sendRequest = (request: ExamRequest) => {
    setIsRequestOpen(false);
    notify.success({
      id: 'directory-request',
      title: t('toast.requestTitle'),
      description: t('toast.requestBody', { exam: request.name }),
      dismissLabel: t('toast.dismiss'),
    });
  };

  const exams = filterDirectory(DIRECTORY_EXAMS, filters);
  const query = filters.query.trim();
  const categoryLabel = t(`categories.${filters.category}`);

  const countLabel = (() => {
    if (status === 'loading') return t('count.loading');
    if (query) {
      return exams.length > 0
        ? t('count.results', { count: exams.length, query })
        : t('count.noResults', { query });
    }
    return filters.category === 'all'
      ? t('count.all', { count: exams.length })
      : t('count.category', { count: exams.length, category: categoryLabel });
  })();

  useEffect(() => {
    const timer = window.setTimeout(() => setAnnouncement(countLabel), ANNOUNCE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [countLabel]);

  const categoryOptions: FilterOption<CategoryFilter>[] = (
    ['all', ...EXAM_CATEGORIES] as const
  ).map((value) => ({ value, label: t(`categories.${value}`) }));
  const countryOptions: FilterOption<CountryFilter>[] = [
    { value: 'all', label: t('countries.all') },
    ...DIRECTORY_COUNTRIES.map((code) => ({
      value: code,
      label: countryName(code, locale),
      leading: <Flag code={code} />,
    })),
  ];

  const openRequest = () => setIsRequestOpen(true);
  const isDefault = directorySearch(filters) === '';
  const clearFilters = () =>
    updateFilters({ query: '', category: DEFAULT_CATEGORY, country: 'all' });

  const content = (() => {
    if (status === 'error') return <DirectoryError onRetry={retry} />;
    if (status === 'loading') return <DirectoryGridSkeleton />;
    if (exams.length === 0) {
      return (
        <DirectoryEmpty
          query={query}
          categoryLabel={
            filters.category !== 'all' && filters.country === 'all' ? categoryLabel : null
          }
          onRequest={openRequest}
          onClear={isDefault ? undefined : clearFilters}
        />
      );
    }
    return (
      <ul aria-label={t('listLabel')} className={`${GRID} enter-stagger`}>
        {exams.map((entry) => (
          <DirectoryCard
            key={entry.id}
            exam={entry}
            isInMyExams={myExamIds.includes(entry.id)}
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

      {status === 'error' ? null : (
        <p className="text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase">
          {countLabel}
        </p>
      )}
      {/* Screen readers hear the count once typing pauses, not on every keystroke. */}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {content}

      {status === 'ready' && exams.length > 0 ? (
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
        initialCategory={filters.category === 'all' ? 'medical' : filters.category}
        initialCountry={filters.country === 'all' ? PRESELECTED_COUNTRY : filters.country}
        initialName={query}
        onSent={sendRequest}
      />
    </div>
  );
}
