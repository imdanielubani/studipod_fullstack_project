'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { cn } from '@/lib/utilities/cn';

import { isFeedLive } from '../../api';
import { FEED_ROUTES } from '../../lib/feed-routes';
import { EditExamsDialog } from './edit-exams-dialog';
import { SuggestionCard, SuggestionRow } from './follow-button';
import {
  SUGGESTION_SOURCES,
  type SuggestedPreview,
  type SuggestionFilter,
  type Suggestions,
  type SuggestionSource,
} from './people-logic';
import { OVERLINE, SuggestedEmpty, SuggestedError, SuggestedSkeleton } from './suggested-states';
import { useLiveSuggestions } from './use-live-people';
import { useSuggestions } from './use-suggestions';

/** How long Try again shows the loading state before the suggestions come back. */
const RETRY_MS = 300;

type ViewState = 'ready' | 'loading' | 'error' | 'empty';

const initialState = (preview: SuggestedPreview): ViewState =>
  preview === 'loading'
    ? 'loading'
    : preview === 'error'
      ? 'error'
      : preview === 'default'
        ? 'ready'
        : 'empty';

const FILTERS: readonly SuggestionFilter[] = ['all', 'partners', 'everyone'];

function filterHref(filter: SuggestionFilter): Route {
  return (
    filter === 'all' ? FEED_ROUTES.suggested : `${FEED_ROUTES.suggested}?from=${filter}`
  ) as Route;
}

type SuggestedForYouProps = { preview: SuggestedPreview; filter: SuggestionFilter };

/**
 * Suggested for you (design 20B · Feed, section 9): everyone matched to your exams, from
 * your study partners' circles and from all of StudiPod, each with Follow (a study partner
 * request). Cards on tablet and desktop, rows on phones. `?from=` shows one group;
 * `?preview=loading|empty|error|edit` shows the other designed states.
 */
export function SuggestedForYou({ preview, filter }: SuggestedForYouProps) {
  const t = useTranslations('Feed.Suggested');
  usePhonePageHeader({ title: t('title'), backHref: FEED_ROUTES.feed, hasTabBar: true });
  const router = useRouter();
  const isLive = isFeedLive();
  const sampleSuggestions = useSuggestions();
  const live = useLiveSuggestions(isLive);
  const suggestions = isLive ? live.suggestions : sampleSuggestions;
  const [sampleState, setState] = useState<ViewState>(() => initialState(preview));
  const [isEditOpen, setIsEditOpen] = useState(!isLive && preview === 'edit');
  const state: ViewState = !isLive
    ? sampleState
    : live.isError
      ? 'error'
      : live.isLoading
        ? 'loading'
        : 'ready';
  // With the API your exams live in My exams; without it, the sample's Edit my exams popup.
  const editExams = () => (isLive ? router.push(SHELL_ROUTES.myExams) : setIsEditOpen(true));

  useEffect(() => {
    if (isLive || sampleState !== 'loading' || preview === 'loading') return undefined;
    const timer = setTimeout(() => setState('ready'), RETRY_MS);
    return () => clearTimeout(timer);
  }, [isLive, sampleState, preview]);

  const total = suggestions.partners.length + suggestions.everyone.length;
  const shown: ViewState = state === 'ready' && total === 0 ? 'empty' : state;
  // The API doesn't say who comes from your partners' circles: one list, no group chips.
  const sources = isLive
    ? (['everyone'] as const)
    : SUGGESTION_SOURCES.filter((source) => filter === 'all' || filter === source);

  return (
    // Tablets: start higher, where the design puts Back to the Feed.
    <div className="flex flex-col gap-5 pb-8 md:-mt-4 lg:mt-0">
      <header className="hidden flex-col items-start gap-1 md:flex">
        <Link
          href={FEED_ROUTES.feed}
          className="flex items-center gap-1.5 rounded-sm text-[13px] leading-[18px] font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          <ShellIcon name="chev-left" size={16} />
          {t('back')}
        </Link>
        <h1 className="mt-4 text-h1 font-bold tracking-[-0.45px] text-fg">{t('title')}</h1>
        <p className="text-body-md text-fg-secondary">{t('subtitle')}</p>
      </header>
      <h1 className="sr-only md:hidden">{t('title')}</h1>

      {!isLive && (shown === 'ready' || shown === 'loading') ? (
        <FilterChips filter={filter} suggestions={suggestions} />
      ) : null}

      {shown === 'loading' ? <SuggestedSkeleton sources={sources} /> : null}
      {shown === 'error' ? (
        <SuggestedError onRetry={() => (isLive ? live.retry() : setState('loading'))} />
      ) : null}
      {shown === 'empty' ? <SuggestedEmpty onEditExams={editExams} /> : null}
      {shown === 'ready' ? <SuggestionGroups sources={sources} suggestions={suggestions} /> : null}

      <EditExamsDialog
        open={isEditOpen}
        onClose={() => {
          setIsEditOpen(false);
          if (sampleState === 'empty') setState('ready');
        }}
      />
    </div>
  );
}

function FilterChips({
  filter,
  suggestions,
}: {
  filter: SuggestionFilter;
  suggestions: Suggestions;
}) {
  const t = useTranslations('Feed.Suggested');
  const countOf = (entry: SuggestionFilter) =>
    entry === 'all'
      ? suggestions.partners.length + suggestions.everyone.length
      : suggestions[entry].length;
  return (
    <nav aria-label={t('filtersLabel')}>
      <ul className="flex flex-wrap gap-2">
        {FILTERS.map((entry) => {
          const isCurrent = entry === filter;
          return (
            <li key={entry}>
              <Link
                href={filterHref(entry)}
                replace
                scroll={false}
                aria-current={isCurrent ? 'page' : undefined}
                className={cn(
                  'flex h-9 items-center rounded-full border px-3.5 text-body-sm font-medium whitespace-nowrap',
                  'transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.97]',
                  'focus-visible:shadow-focus focus-visible:outline-none',
                  isCurrent
                    ? 'border-line-brand bg-brand-soft text-link'
                    : 'border-line bg-surface text-fg hover:border-line-strong',
                )}
              >
                {t(`filters.${entry}`, { count: countOf(entry) })}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

type SuggestionGroupsProps = { sources: readonly SuggestionSource[]; suggestions: Suggestions };

function SuggestionGroups({ sources, suggestions }: SuggestionGroupsProps) {
  const t = useTranslations('Feed.Suggested');
  return (
    <div className="flex flex-col gap-5">
      {sources
        .filter((source) => suggestions[source].length > 0)
        .map((source) => (
          <section
            key={source}
            aria-labelledby={`suggested-${source}`}
            className="flex flex-col gap-3"
          >
            <h2 id={`suggested-${source}`} className={OVERLINE}>
              {t(`groups.${source}`)}
            </h2>
            <ul className="flex enter-stagger flex-col gap-4 md:grid md:grid-cols-3 md:gap-4 xl:grid-cols-[repeat(auto-fill,minmax(160px,1fr))]">
              {suggestions[source].map((person) => (
                <li key={person.id}>
                  <SuggestionRow person={person} className="md:hidden" />
                  <SuggestionCard person={person} isGrid className="hidden h-full md:flex" />
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}
