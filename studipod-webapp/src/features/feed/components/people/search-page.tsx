'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { cn } from '@/lib/utilities/cn';
import { replaceUrlInPlace } from '@/hooks/use-route-search-params';

import { isFeedLive } from '../../api';
import { FEED_ROUTES } from '../../lib/feed-routes';
import { useFeedStore } from '../../lib/feed-store';
import {
  SEARCH_PANEL_ID,
  searchFeed,
  searchTabId,
  SEARCH_TABS,
  type SearchTab,
} from './people-logic';
import { RecentSearches } from './search-recent';
import { NoResults, SearchResultsPanel } from './search-results';
import { useLivePeopleSearch } from './use-live-people';
import { useLivePostSearch } from './use-live-post-search';

type FeedSearchProps = { initialQuery: string; initialTab: SearchTab };

/** Keeps the search in the address (so Back and a shared link return to it) without a reload. */
function writeUrl(query: string, tab: SearchTab) {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query);
  if (tab !== 'top') params.set('tab', tab);
  const search = params.toString();
  replaceUrlInPlace(search ? `${FEED_ROUTES.search}?${search}` : FEED_ROUTES.search);
}

/**
 * Feed search (design 20B · Feed, "Search and people"): results as you type, on Top, People
 * and Posts tabs; nothing typed shows your recent searches. Matches stand out in captions.
 * With the API, people come from Discover and posts from the server's search (every post you
 * could open, not only those on screen).
 */
export function FeedSearch({ initialQuery, initialTab }: FeedSearchProps) {
  const t = useTranslations('Feed.Search');
  usePhonePageHeader({ title: t('title'), backHref: FEED_ROUTES.feed, hasTabBar: true });
  const [query, setQuery] = useState(initialQuery);
  const [tab, setTab] = useState<SearchTab>(initialTab);
  const inputRef = useRef<HTMLInputElement>(null);
  const addRecentSearch = useFeedStore((state) => state.addRecentSearch);
  const myPosts = useFeedStore((state) => state.myPosts);
  const blocked = useFeedStore((state) => state.blocked);
  const hidden = useFeedStore((state) => state.hidden);
  const deleted = useFeedStore((state) => state.deleted);
  const isLive = isFeedLive();
  const live = useLivePeopleSearch(query, isLive);
  const livePosts = useLivePostSearch(query, isLive);
  const sampleResults = useMemo(
    () => (isLive ? null : searchFeed({ query, myPosts, blocked, hidden, deleted })),
    [isLive, query, myPosts, blocked, hidden, deleted],
  );
  const results = useMemo(
    () =>
      sampleResults ?? {
        people: live.people,
        posts: [],
        postAuthorIds: new Set<string>(),
      },
    [sampleResults, live.people],
  );
  const postCount = isLive ? livePosts.posts.length : results.posts.length;
  const hasQuery = query.trim().length > 0;
  const hasResults = results.people.length > 0 || postCount > 0;
  const isSearching = isLive && (live.isLoading || livePosts.isLoading);
  const isFailed = isLive && (live.isError || livePosts.isError);
  const retry = () => {
    if (live.isError) live.retry();
    if (livePosts.isError) livePosts.retry();
  };

  const change = (next: string, nextTab: SearchTab = tab) => {
    setQuery(next);
    setTab(nextTab);
    writeUrl(next, nextTab);
  };
  const searchFor = (term: string) => {
    change(term, 'top');
    addRecentSearch(term);
    inputRef.current?.focus();
  };

  // Tablets: the column starts 8px under the top bar, as on desktop (design). Phones: the
  // tabs sit right under the bar that holds the field.
  return (
    <div className="mx-auto flex w-full max-w-[740px] flex-col gap-4 pb-8 max-md:-mt-4 md:-mt-4 lg:mt-0">
      <Link
        href={FEED_ROUTES.feed}
        className="hidden w-fit items-center gap-1.5 rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none md:flex"
      >
        <ShellIcon name="chev-left" size={16} />
        {t('back')}
      </Link>
      <h1 className="sr-only">{t('title')}</h1>
      <SearchField
        inputRef={inputRef}
        query={query}
        onChange={(next) => change(next)}
        onSubmit={() => addRecentSearch(query)}
      />
      {hasQuery ? (
        <>
          <SearchTabs value={tab} onChange={(next) => change(query, next)} />
          <p aria-live="polite" className="sr-only">
            {t('results', { people: results.people.length, posts: postCount })}
          </p>
          {hasResults ? (
            <SearchResultsPanel
              key={tab}
              tab={tab}
              query={query}
              results={results}
              onSeeAllPeople={() => change(query, 'people')}
              onOpenResult={() => addRecentSearch(query)}
              {...(isLive ? { livePosts } : {})}
            />
          ) : isSearching ? (
            <p role="status" className="py-10 text-center text-body-sm text-fg-secondary">
              {t('searching')}
            </p>
          ) : isFailed ? (
            <LiveSearchError onRetry={retry} />
          ) : (
            <NoResults query={query} onSearch={searchFor} />
          )}
        </>
      ) : (
        <RecentSearches onSearch={searchFor} />
      )}
    </div>
  );
}

/** People or posts couldn't be looked up (the API didn't answer), with Try again. */
function LiveSearchError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('Feed.Search');
  return (
    <div
      role="alert"
      className="flex animate-enter flex-col items-center gap-2 px-6 py-10 text-center"
    >
      <p className="text-body-md font-semibold text-fg">{t('errorTitle')}</p>
      <p className="text-body-sm text-fg-secondary">{t('errorBody')}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-1 h-9 cursor-pointer rounded-lg border border-line bg-surface px-4 text-body-md font-medium text-fg transition-[background-color,transform] duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.97] motion-reduce:transition-none"
      >
        {t('tryAgain')}
      </button>
    </div>
  );
}

type SearchFieldProps = {
  inputRef: React.RefObject<HTMLInputElement | null>;
  query: string;
  onChange: (query: string) => void;
  onSubmit: () => void;
};

/** Tablets and desktops open with the field ready to type in (design: the field is focused). */
const WIDE_QUERY = '(min-width: 768px)';

/**
 * The search field. On phones it sits in the top bar beside Back, a grey rounded field
 * (design "Mobile / Feed, Search"); wider screens show it under Back to the Feed.
 */
function SearchField({ inputRef, query, onChange, onSubmit }: SearchFieldProps) {
  const t = useTranslations('Feed.Search');
  const id = useId();
  useEffect(() => {
    if (window.matchMedia(WIDE_QUERY).matches) inputRef.current?.focus({ preventScroll: true });
  }, [inputRef]);
  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className="relative max-md:fixed max-md:top-2 max-md:right-4 max-md:left-14 max-md:z-40"
    >
      <label htmlFor={id} className="sr-only">
        {t('label')}
      </label>
      <ShellIcon
        name="search"
        size={20}
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-icon-strong md:left-4 md:size-5"
      />
      <input
        ref={inputRef}
        id={id}
        type="search"
        value={query}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t('placeholder')}
        autoComplete="off"
        enterKeyHint="search"
        className={cn(
          // Phones: 16px text so iOS does not zoom into the field.
          'h-10 w-full rounded-[10px] bg-subtle pr-10 pl-9 text-[16px] text-fg placeholder:text-fg-tertiary md:h-12 md:rounded-xl md:border md:border-line md:bg-surface md:pr-12 md:pl-12 md:text-body-md md:focus:placeholder:text-transparent',
          'transition-[border-color,box-shadow] duration-150 ease-out [&::-webkit-search-cancel-button]:hidden',
          'focus-visible:outline-none max-md:focus-visible:shadow-focus md:focus-visible:border-2 md:focus-visible:border-[#2563eb] md:focus-visible:pl-[47px]',
        )}
      />
      {query ? (
        <button
          type="button"
          onClick={() => {
            onChange('');
            inputRef.current?.focus();
          }}
          aria-label={t('clear')}
          className="absolute top-1/2 right-1 grid size-8 -translate-y-1/2 animate-fade-in cursor-pointer place-items-center rounded-lg text-icon-strong transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none md:right-2 md:size-9"
        >
          <ShellIcon name="x" size={18} className="max-md:size-4" />
        </button>
      ) : null}
    </form>
  );
}

const MOVES: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 };

/** Top · People · Posts: an underlined row, the tabs sharing the row evenly on phones. */
function SearchTabs({ value, onChange }: { value: SearchTab; onChange: (tab: SearchTab) => void }) {
  const t = useTranslations('Feed.Search');
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = SEARCH_TABS.indexOf(value);
    const move = MOVES[event.key];
    let next: number | null = null;
    if (move !== undefined) next = (index + move + SEARCH_TABS.length) % SEARCH_TABS.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = SEARCH_TABS.length - 1;
    if (next === null) return;
    event.preventDefault();
    const tab = SEARCH_TABS[next] ?? 'top';
    onChange(tab);
    requestAnimationFrame(() => document.getElementById(searchTabId(tab))?.focus());
  };
  return (
    <div
      role="tablist"
      aria-label={t('tabsLabel')}
      onKeyDown={onKeyDown}
      className="-mx-4 flex border-b border-line md:mx-0 md:gap-6"
    >
      {SEARCH_TABS.map((tab) => {
        const isSelected = tab === value;
        return (
          <button
            key={tab}
            id={searchTabId(tab)}
            type="button"
            role="tab"
            aria-selected={isSelected}
            aria-controls={SEARCH_PANEL_ID}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onChange(tab)}
            className={cn(
              'relative flex h-11 flex-1 cursor-pointer items-center justify-center text-body-md font-medium md:h-[46px] md:flex-none',
              'transition-colors duration-200 ease-out focus-visible:shadow-focus focus-visible:outline-none',
              isSelected ? 'text-fg' : 'text-fg-secondary hover:text-fg',
            )}
          >
            {t(`tabs.${tab}`)}
            {isSelected ? (
              <span
                aria-hidden
                className="absolute inset-x-0 -bottom-px h-0.5 animate-fade-in rounded-full bg-link"
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
