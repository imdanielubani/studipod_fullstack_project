'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import {
  FilterMenu,
  type FilterOption,
} from '@/features/examinations/components/directory/filter-menu';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import {
  activeFilterCount,
  CANDIDATES,
  DEFAULT_FILTERS,
  RESET_FILTERS,
  discoverCandidates,
  MY_EXAMS,
  PAGE_SIZE,
  SAMPLE_ERROR_REFERENCE,
  SORT_OPTIONS,
  type Candidate,
  type DiscoverFilters,
  type SortOption,
} from '../../lib/sample-partners';
import { CARD, SCROLL_AREA } from '../partner-bits';
import { CandidateCard, type ConnectState } from './candidate-card';
import {
  CandidateGridSkeleton,
  DiscoverChooseExam,
  DiscoverEmpty,
  DiscoverError,
  type WideningSuggestion,
} from './discover-states';
import { FilterFields } from './filter-fields';
import { FiltersDrawer } from './filters-drawer';
import { SortDialog } from './sort-dialog';

/** How long typing must pause before the new count is read out. */
const ANNOUNCE_DELAY_MS = 600;
const MAX_QUERY_LENGTH = 80;

const GRID =
  'grid grid-cols-1 gap-4 @min-[560px]/results:grid-cols-2 @min-[760px]/results:grid-cols-3 md:gap-5';

type DiscoverViewProps = {
  initialStatus: 'ready' | 'loading' | 'error';
  initialFilters: DiscoverFilters;
  isEmailVerified: boolean;
  connectStateOf: (candidateId: string) => ConnectState;
  onOpenProfile: (candidate: Candidate) => void;
  onConnect: (candidate: Candidate) => void;
};

/**
 * Discover (design "Partners — discover"): candidates for the selected exam, best match
 * first. Desktop keeps the filters in a left column; tablet and phones open them in a
 * panel from a "Filters · 3" button, and phones also show the applied filters as chips.
 */
export function DiscoverView({
  initialStatus,
  initialFilters,
  isEmailVerified,
  connectStateOf,
  onOpenProfile,
  onConnect,
}: DiscoverViewProps) {
  const t = useTranslations('Partners');
  const isWide = useMediaQuery(TABLET_UP);
  const searchId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [status, setStatus] = useState(initialStatus);
  const [filters, setFilters] = useState(initialFilters);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortOption>('best');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isBannerShown, setIsBannerShown] = useState(!isEmailVerified);
  const [announcement, setAnnouncement] = useState('');

  const results = discoverCandidates(CANDIDATES, filters, query, sort);
  const shown = results.slice(0, visibleCount);
  const search = query.trim();
  const filterCount = activeFilterCount(filters);

  const applyFilters = (next: DiscoverFilters) => {
    setFilters(next);
    setVisibleCount(PAGE_SIZE);
  };
  const patchFilters = (patch: Partial<DiscoverFilters>) => applyFilters({ ...filters, ...patch });
  const clearAll = () => {
    applyFilters(DEFAULT_FILTERS);
    setQuery('');
  };

  const countFor = (next: DiscoverFilters) =>
    discoverCandidates(CANDIDATES, next, query, sort).length;

  // Each suggestion loosens one thing and says how many candidates that brings back.
  const loosenings: { id: string; label: string; next: DiscoverFilters; nextQuery: string }[] = [];
  if (search) {
    loosenings.push({ id: 'search', label: t('empty.clearSearch'), next: filters, nextQuery: '' });
  }
  if (filters.education.length > 0) {
    loosenings.push({
      id: 'education',
      label: t('empty.allowAnyEducation'),
      next: { ...filters, education: [] },
      nextQuery: query,
    });
  }
  if (filters.onlyMyCountry || filters.country !== 'all') {
    loosenings.push({
      id: 'country',
      label: t('empty.allowAnyCountry'),
      next: { ...filters, onlyMyCountry: false, country: 'all' },
      nextQuery: query,
    });
  }
  if (filters.timezone !== 'any') {
    loosenings.push({
      id: 'timezone',
      label: t('empty.allowAnyTimezone'),
      next: { ...filters, timezone: 'any' },
      nextQuery: query,
    });
  }
  const suggestions: WideningSuggestion[] = loosenings
    .map((entry) => ({
      id: entry.id,
      label: entry.label,
      count: discoverCandidates(CANDIDATES, entry.next, entry.nextQuery, sort).length,
      apply: () => {
        applyFilters(entry.next);
        setQuery(entry.nextQuery);
      },
    }))
    .filter((entry) => entry.count > 0);

  const summary = (() => {
    if (status === 'loading') return t('discover.loading');
    if (filters.exam === null) return t('chooseExam.summary');
    if (search) return t('discover.resultsBody', { count: results.length, query: search });
    return t(isWide ? 'discover.showing' : 'discover.showingShort', {
      shown: shown.length,
      total: results.length,
    });
  })();

  useEffect(() => {
    const timer = window.setTimeout(() => setAnnouncement(summary), ANNOUNCE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [summary]);

  const retry = () => {
    setStatus('ready');
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  const resendEmail = () =>
    notify.success({
      id: 'partners-verify',
      title: t('discover.verifySentTitle'),
      description: t('discover.verifySentBody'),
      dismissLabel: t('toastDismiss'),
    });

  const sortOptions: FilterOption<SortOption>[] = SORT_OPTIONS.map((value) => ({
    value,
    label: t(`sort.${value}`),
  }));
  const examName = MY_EXAMS.find((exam) => exam.id === filters.exam)?.name ?? '';
  const chips = [
    examName,
    filters.matchSchedule ? t('filters.overlapping') : null,
    filters.timezone !== 'any' ? t(`filters.timezones.${filters.timezone}`) : null,
    ...filters.education.map((level) => t(`filters.educationLevels.${level}`)),
    filters.country !== 'all' ? t(`filters.countries.${filters.country}`) : null,
  ].filter((chip): chip is string => Boolean(chip));

  const resultsContent = (() => {
    if (status === 'error') {
      return <DiscoverError onRetry={retry} reference={SAMPLE_ERROR_REFERENCE} />;
    }
    if (status === 'loading') return <CandidateGridSkeleton className={GRID} />;
    if (filters.exam === null) return <DiscoverChooseExam />;
    if (results.length === 0) return <DiscoverEmpty suggestions={suggestions} onClear={clearAll} />;
    return (
      <>
        <ul aria-label={t('discover.listLabel')} className={cn(GRID, 'enter-stagger')}>
          {shown.map((candidate) => (
            <CandidateCard
              key={candidate.id}
              candidate={candidate}
              connectState={connectStateOf(candidate.id)}
              isConnectDisabled={!isEmailVerified}
              onOpenProfile={() => onOpenProfile(candidate)}
              onConnect={() => onConnect(candidate)}
            />
          ))}
        </ul>
        {results.length > shown.length ? (
          <Button
            variant="secondary"
            size="md"
            onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            className="h-11 w-full self-center md:h-10 md:w-auto"
          >
            {t('discover.showMore')}
          </Button>
        ) : null}
      </>
    );
  })();

  const heading = (() => {
    if (status !== 'ready' || filters.exam === null) return t('discover.heading');
    if (results.length === 0)
      return search ? t('empty.searchTitle', { query: search }) : t('empty.title');
    return search ? t('discover.resultsHeading', { query: search }) : t('discover.heading');
  })();

  return (
    // Tablet and desktop: the filters, search and sort stay still; only "Recommended for
    // you" and its cards scroll (phones keep the search pinned under the tabs instead).
    <div className="flex items-start gap-6 md:min-h-0 md:flex-1 md:items-stretch">
      <aside
        aria-label={t('filters.title')}
        className={cn(
          CARD,
          'scrollbar-none hidden w-[272px] shrink-0 flex-col gap-5 self-start overflow-y-auto overscroll-contain p-5 xl:flex xl:max-h-full',
        )}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-h4 font-semibold text-fg">{t('filters.title')}</h2>
          <button
            type="button"
            onClick={() => applyFilters(RESET_FILTERS)}
            className="h-8 cursor-pointer rounded-md px-1 text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {t('filters.reset')}
          </button>
        </div>
        <FilterFields filters={filters} onChange={patchFilters} />
      </aside>

      <div className="@container/results flex min-w-0 flex-1 flex-col gap-4 md:min-h-0 md:gap-5">
        {isBannerShown ? (
          <div
            role="status"
            className="flex shrink-0 animate-fade-in items-start gap-3 rounded-xl border border-info-subtle bg-info-bg py-3 pr-1.5 pl-3 sm:items-center md:pr-2 md:pl-4"
          >
            <ShellIcon name="mail" size={18} className="mt-0.5 shrink-0 text-link sm:mt-0" />
            {/* Phones: the message takes the full width and the action sits under it. */}
            <div className="flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
              <p className="min-w-0 text-body-sm text-pretty text-fg sm:flex-1">
                {t('discover.verify')}
              </p>
              <button
                type="button"
                onClick={resendEmail}
                className="-mx-1 min-h-8 shrink-0 cursor-pointer rounded-md px-1 text-body-sm font-medium whitespace-nowrap text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
              >
                {t('discover.verifyResend')}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setIsBannerShown(false)}
              aria-label={t('discover.verifyDismiss')}
              className="-my-1.5 grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-icon-strong hover:bg-black/5 focus-visible:shadow-focus focus-visible:outline-none sm:my-0"
            >
              <ShellIcon name="x" size={16} />
            </button>
          </div>
        ) : null}

        {/* Phones: pinned right below the tabs (see FindPartners), so only the cards scroll. */}
        <div className="sticky top-[124px] z-10 -mx-4 -mt-4 -mb-4 flex flex-col gap-3 bg-canvas px-4 py-4 md:static md:m-0 md:shrink-0 md:gap-4 md:bg-transparent md:p-0">
          <div className="flex gap-3 md:flex-wrap">
            <div className="relative min-w-0 flex-1 md:flex-[1_1_220px]">
              <label htmlFor={searchId} className="sr-only">
                {t('search.label')}
              </label>
              <ShellIcon
                name="search"
                size={18}
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-icon"
              />
              <input
                id={searchId}
                type="search"
                value={query}
                maxLength={MAX_QUERY_LENGTH}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setVisibleCount(PAGE_SIZE);
                }}
                placeholder={isWide ? t('search.placeholder') : t('search.placeholderShort')}
                autoComplete="off"
                className={cn(
                  'h-11 w-full rounded-[10px] border border-line bg-surface pr-3 pl-10 text-body-md text-fg outline-none placeholder:text-fg-tertiary md:h-10',
                  'transition-[border-color,box-shadow] duration-150 ease-out hover:border-line-strong focus:border-focus focus:shadow-focus',
                )}
              />
            </div>
            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              aria-haspopup="dialog"
              aria-label={t('filters.buttonLabel', { count: filterCount })}
              className={cn(
                'relative flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-line bg-surface text-body-md font-medium text-fg max-md:w-11 md:h-10 md:px-3.5 xl:hidden',
                'transition-[background-color,border-color,transform] duration-150 ease-out hover:border-line-strong hover:bg-subtle active:scale-[0.98]',
                'focus-visible:shadow-focus focus-visible:outline-none',
              )}
            >
              <ShellIcon name="menu" size={18} />
              <span className="hidden md:inline">
                {t('filters.button', { count: filterCount })}
              </span>
              {filterCount > 0 ? (
                <span
                  aria-hidden
                  key={filterCount}
                  className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 animate-pop place-items-center rounded-full border-2 border-canvas bg-action-primary px-1 text-caption font-semibold text-on-brand md:hidden"
                >
                  {filterCount}
                </span>
              ) : null}
            </button>
            <FilterMenu
              prefix={t('sort.prefix')}
              menuLabel={t('sort.menu')}
              options={sortOptions}
              value={sort}
              onChange={setSort}
              align="end"
              className="hidden md:block"
            />
          </div>

          {chips.length > 0 ? (
            <ul
              aria-label={t('filters.chips')}
              className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 md:hidden"
            >
              {chips.map((chip) => (
                <li key={chip} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsDrawerOpen(true)}
                    className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-line-brand bg-brand-soft px-3 text-body-sm font-medium text-link focus-visible:shadow-focus focus-visible:outline-none"
                  >
                    <ShellIcon name="check" size={14} />
                    {chip}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className={cn('flex flex-col gap-4 md:gap-5', SCROLL_AREA)}>
          <div className="flex items-end justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h2
                ref={headingRef}
                tabIndex={-1}
                className="text-h4 font-semibold text-fg focus:outline-none md:text-h3"
              >
                {heading}
              </h2>
              {status === 'ready' && results.length > 0 ? (
                <p className="text-caption text-fg-secondary md:text-body-sm">{summary}</p>
              ) : null}
            </div>
            <SortDialog value={sort} onChange={setSort} className="shrink-0 md:hidden" />
          </div>

          {resultsContent}
        </div>

        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
      </div>

      <FiltersDrawer
        open={isDrawerOpen}
        filters={filters}
        countFor={countFor}
        onApply={(next) => {
          applyFilters(next);
          setIsDrawerOpen(false);
        }}
        onClose={() => setIsDrawerOpen(false)}
      />
    </div>
  );
}
