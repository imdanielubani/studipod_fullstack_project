'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { loadAuthApi } from '@/features/authentication/api';
import {
  FilterMenu,
  type FilterOption,
} from '@/features/examinations/components/directory/filter-menu';
import { useDebouncedValue } from '@/features/onboarding/components/profession/use-debounced-value';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';

import type {
  CandidateCard as CandidateCardData,
  PartnersOverview,
  SortOption,
} from '../../api/contract';
import { useDiscover, useDiscoverCounts } from '../../hooks/use-partners';
import {
  activeFilterCount,
  countryOptions,
  defaultFilters,
  discoverQuery,
  isAtStart,
  placeOptions,
  resetFilters,
  type DiscoverFilters,
} from '../../lib/discover-filters';
import { CARD, SCROLL_AREA } from '../partner-bits';
import { CandidateCard } from './candidate-card';
import {
  CandidateGridSkeleton,
  DiscoverChooseExam,
  DiscoverEmpty,
  DiscoverError,
  DiscoverNoneYet,
  type WideningSuggestion,
} from './discover-states';
import { FilterFields } from './filter-fields';
import { FiltersDrawer } from './filters-drawer';
import { SortDialog } from './sort-dialog';

/** How long typing must pause before the new count is read out. */
const ANNOUNCE_DELAY_MS = 600;
/** How long typing must pause before searching. */
const SEARCH_DELAY_MS = 300;
const MAX_QUERY_LENGTH = 80;

const GRID =
  'grid grid-cols-1 gap-4 @min-[560px]/results:grid-cols-2 @min-[760px]/results:grid-cols-3 md:gap-5';

type DiscoverViewProps = {
  overview: PartnersOverview;
  onOpenProfile: (candidate: CandidateCardData) => void;
  onConnect: (candidate: CandidateCardData, examName: string) => void;
  /** Someone who already asked you: go to Requests. */
  onRespond: () => void;
};

type Loosening = { id: string; label: string; next: DiscoverFilters; nextQuery: string };

/**
 * Discover (design "Partners, discover"): candidates for the candidate's exams, best match
 * first. It opens with nothing filtered ("All my exams", Filters · 0); filters narrow it only
 * once the candidate picks them, and Reset goes back to that start. Desktop keeps the filters
 * in a left column; tablet and phones open them in a panel from a "Filters · 3" button, and phones also show the applied filters as chips.
 * The search waits for a pause in typing; "Show more" loads the next page.
 */
export function DiscoverView({ overview, onOpenProfile, onConnect, onRespond }: DiscoverViewProps) {
  const t = useTranslations('Partners');
  const isWide = useMediaQuery(TABLET_UP);
  const searchId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { rules } = overview;
  const isEmailVerified = overview.emailVerified;
  const hasExams = overview.myExams.length > 0;
  const [filters, setFilters] = useState(defaultFilters);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortOption>(() =>
    rules.sortOptions.includes('best') ? 'best' : (rules.sortOptions[0] ?? 'best'),
  );
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isBannerShown, setIsBannerShown] = useState(!isEmailVerified);
  const [isResending, setIsResending] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const typed = useDebouncedValue(query, SEARCH_DELAY_MS);
  const search = typed.trim();
  // Without exams there is nobody to match: the "add an exam" state shows instead.
  const listQuery = hasExams ? discoverQuery(filters, search, sort, rules.pageSize) : null;
  const discover = useDiscover(listQuery);
  const pages = discover.data?.pages ?? [];
  const results = pages.flatMap((page) => page.items);
  const total = pages.at(-1)?.total ?? 0;
  // The chosen exam's languages and countries (the overview's until the first page arrives).
  const facets = pages[0]?.facets ?? null;
  const filterCount = activeFilterCount(filters);
  const isLoading = listQuery !== null && discover.isPending;
  const hasFailed = discover.isError && results.length === 0;

  const applyFilters = (next: DiscoverFilters) => setFilters(next);
  const patchFilters = (patch: Partial<DiscoverFilters>) => applyFilters({ ...filters, ...patch });
  const canReset = !isAtStart(filters, query);
  // Back to where the page started: all my exams, nothing filtered, no search.
  const reset = () => {
    applyFilters(resetFilters());
    setQuery('');
  };

  // Each suggestion loosens one thing and says how many candidates that brings back.
  const loosenings: Loosening[] = [];
  if (search) {
    loosenings.push({ id: 'search', label: t('empty.clearSearch'), next: filters, nextQuery: '' });
  }
  if (filters.education.length > 0) {
    loosenings.push({
      id: 'education',
      label: t('empty.allowAnyEducation'),
      next: { ...filters, education: [] },
      nextQuery: search,
    });
  }
  if (filters.country !== null) {
    loosenings.push({
      id: 'country',
      label: t('empty.allowAnyCountry'),
      next: { ...filters, country: null },
      nextQuery: search,
    });
  }
  if (filters.timezone !== 'any') {
    loosenings.push({
      id: 'timezone',
      label: t('empty.allowAnyTimezone'),
      next: { ...filters, timezone: 'any' },
      nextQuery: search,
    });
  }
  if (filters.matchSchedule) {
    loosenings.push({
      id: 'schedule',
      label: t('empty.allowAnySchedule'),
      next: { ...filters, matchSchedule: false },
      nextQuery: search,
    });
  }
  if (filters.exam !== null) {
    loosenings.push({
      id: 'exam',
      label: t('empty.allowAllExams'),
      next: { ...filters, exam: null },
      nextQuery: search,
    });
  }
  const isEmpty = listQuery !== null && discover.isSuccess && results.length === 0;
  const counts = useDiscoverCounts(
    loosenings.map((entry) => ({
      id: entry.id,
      query: isEmpty ? discoverQuery(entry.next, entry.nextQuery, sort, 1) : null,
    })),
  );
  const suggestions: WideningSuggestion[] = loosenings
    .map((entry, index) => ({
      id: entry.id,
      label: entry.label,
      count: counts[index]?.data ?? 0,
      apply: () => {
        applyFilters(entry.next);
        setQuery(entry.nextQuery);
      },
    }))
    .filter((entry) => entry.count > 0);

  const summary = (() => {
    if (isLoading) return t('discover.loading');
    if (!hasExams) return t('chooseExam.summary');
    if (search) return t('discover.resultsBody', { count: total, query: search });
    return t(isWide ? 'discover.showing' : 'discover.showingShort', {
      shown: results.length,
      total,
    });
  })();

  useEffect(() => {
    const timer = window.setTimeout(() => setAnnouncement(summary), ANNOUNCE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [summary]);

  const retry = () => {
    void discover.refetch();
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  const showMore = async () => {
    const next = await discover.fetchNextPage();
    if (next.isError) {
      notify.error({
        id: 'partners-more',
        title: t('error.title'),
        description: t('error.body'),
        dismissLabel: t('toastDismiss'),
      });
    }
  };

  const resendEmail = async () => {
    setIsResending(true);
    try {
      await (await loadAuthApi()).resendVerification();
      notify.success({
        id: 'partners-verify',
        title: t('discover.verifySentTitle'),
        description: t('discover.verifySentBody'),
        dismissLabel: t('toastDismiss'),
      });
    } catch {
      notify.error({
        id: 'partners-verify',
        title: t('discover.verifyFailedTitle'),
        description: t('discover.verifyFailedBody'),
        dismissLabel: t('toastDismiss'),
      });
    } finally {
      setIsResending(false);
    }
  };

  const sortOptions: FilterOption<SortOption>[] = rules.sortOptions.map((value) => ({
    value,
    label: t(`sort.${value}`),
  }));
  // A chip only for one chosen exam: "All my exams" is the start, not a filter.
  const examName = overview.myExams.find((exam) => exam.id === filters.exam)?.name ?? '';
  const examNameOf = (candidate: CandidateCardData) =>
    candidate.examName ||
    overview.myExams.find((exam) => exam.id === candidate.examId)?.name ||
    examName;
  // With more than one exam, each card says which exam it matched on.
  const showsExam = overview.myExams.length > 1;
  const labelOf = (list: readonly { code: string; label: string }[], code: string | null) =>
    list.find((entry) => entry.code === code)?.label ?? null;
  const countries = countryOptions(facets, overview, filters.country);
  const countryChip =
    filters.country === null
      ? null
      : countries.home?.code === filters.country
        ? t('filters.countries.mine', { country: countries.home.label })
        : labelOf(countries.others, filters.country);
  const chips = [
    examName,
    filters.matchSchedule ? t('filters.overlapping') : null,
    filters.timezone !== 'any'
      ? t(`filters.timezones.${filters.timezone}`, { hours: rules.nearTimezoneHours })
      : null,
    ...filters.education.map(
      (id) => overview.options.educationLevels.find((level) => level.id === id)?.label ?? null,
    ),
    labelOf(
      placeOptions(facets?.languages, overview.options.languages, filters.language),
      filters.language,
    ),
    countryChip,
  ].filter((chip): chip is string => Boolean(chip));

  const resultsContent = (() => {
    if (!hasExams) return <DiscoverChooseExam />;
    if (hasFailed) {
      const reference = isApiError(discover.error) ? (discover.error.requestId ?? '') : '';
      return (
        <DiscoverError
          onRetry={retry}
          isRetrying={discover.isFetching}
          reference={reference.slice(0, 8).toUpperCase()}
        />
      );
    }
    if (isLoading) return <CandidateGridSkeleton className={GRID} />;
    if (results.length === 0) {
      // Nothing filtered and still nobody: there is nobody to match yet, not a filter problem.
      if (!canReset) return <DiscoverNoneYet />;
      return <DiscoverEmpty suggestions={suggestions} onClear={reset} />;
    }
    return (
      <>
        <ul
          aria-label={t('discover.listLabel')}
          aria-busy={discover.isPlaceholderData || undefined}
          className={cn(
            GRID,
            'enter-stagger transition-opacity duration-150 ease-out',
            discover.isPlaceholderData && 'opacity-60',
          )}
        >
          {results.map((candidate) => (
            <CandidateCard
              key={candidate.id}
              candidate={candidate}
              examName={showsExam ? examNameOf(candidate) : null}
              isConnectDisabled={!isEmailVerified}
              onOpenProfile={() => onOpenProfile(candidate)}
              onConnect={() => onConnect(candidate, examNameOf(candidate))}
              onRespond={onRespond}
            />
          ))}
        </ul>
        {discover.hasNextPage ? (
          <Button
            variant="secondary"
            size="md"
            onClick={() => void showMore()}
            isLoading={discover.isFetchingNextPage}
            loadingLabel={t('discover.loadingMore')}
            className="h-11 w-full self-center md:h-10 md:w-auto"
          >
            {t('discover.showMore')}
          </Button>
        ) : null}
      </>
    );
  })();

  const heading = (() => {
    if (isLoading || hasFailed || !hasExams) return t('discover.heading');
    if (results.length === 0) {
      if (!canReset) return t('discover.heading');
      return search ? t('empty.searchTitle', { query: search }) : t('empty.title');
    }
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
            onClick={reset}
            disabled={!canReset}
            aria-disabled={!canReset}
            className={cn(
              'h-8 rounded-md px-1 text-body-md font-medium transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
              canReset
                ? 'cursor-pointer text-link hover:underline'
                : 'cursor-not-allowed text-fg-disabled',
            )}
          >
            {t('filters.reset')}
          </button>
        </div>
        <FilterFields
          overview={overview}
          facets={facets}
          filters={filters}
          onChange={patchFilters}
        />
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
                onClick={() => void resendEmail()}
                disabled={isResending}
                aria-busy={isResending || undefined}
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
                onChange={(event) => setQuery(event.target.value)}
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
                // Couldn't load: the card sits right under the search, as in the design.
                className={cn(
                  'text-h4 font-semibold text-fg focus:outline-none md:text-h3',
                  hasFailed && 'sr-only',
                )}
              >
                {heading}
              </h2>
              {!isLoading && !hasFailed && results.length > 0 ? (
                <p className="text-caption text-fg-secondary md:text-body-sm">{summary}</p>
              ) : null}
            </div>
            <SortDialog
              value={sort}
              options={rules.sortOptions}
              onChange={setSort}
              className="shrink-0 md:hidden"
            />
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
        overview={overview}
        search={search}
        sort={sort}
        onApply={(next) => {
          applyFilters(next);
          setIsDrawerOpen(false);
        }}
        onClose={() => setIsDrawerOpen(false)}
      />
    </div>
  );
}
