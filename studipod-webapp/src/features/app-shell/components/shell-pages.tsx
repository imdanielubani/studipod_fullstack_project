'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { REMOTE_SEARCH_TYPES, type RemoteSearchType } from '../api/search-api';

import { cn } from '@/lib/utilities/cn';
import { focusWithoutKeyboard, keepFocus } from '@/lib/utilities/focus';

import type { SearchSection } from '../lib/search';
import { PAGE_LIMIT, useGlobalSearch, useSearchSectionMore } from '../lib/use-global-search';
import { SearchResults, SearchRow } from './search-results';
import { ShellIcon } from './shell-icon';

/**
 * Search page: the phone destination of the top-bar search (design "Mobile / Search"). The
 * field is focused on arrival (not on touch screens, where the keyboard waits for a tap on
 * it); results group by People, Exams, Groups, Sessions, Chats, Pages, Help articles and
 * Actions. Each server section with more results offers "Show more".
 */
export function SearchPage() {
  const t = useTranslations('Shell.Search');
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState('');
  const search = useGlobalSearch(query, PAGE_LIMIT);
  useEffect(() => {
    focusWithoutKeyboard(inputRef.current);
  }, []);

  return (
    <section aria-labelledby="search-title" className="flex flex-col gap-4 p-4 md:p-0">
      <h1
        id="search-title"
        className="sr-only md:not-sr-only md:text-h3 md:font-semibold md:text-fg"
      >
        {t('dialogLabel')}
      </h1>
      <div
        className={cn(
          'flex h-12 items-center gap-2 rounded-md border border-line bg-surface pl-3',
          'transition-[border-color,box-shadow] duration-150 ease-out focus-within:border-focus focus-within:shadow-focus',
        )}
      >
        <ShellIcon name="search" size={20} className="text-icon" />
        <input
          ref={inputRef}
          type="search"
          aria-label={t('inputLabel')}
          aria-controls={listId}
          placeholder={t('placeholder')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          className="h-full min-w-0 flex-1 bg-transparent text-body-lg text-fg outline-none placeholder:text-fg-tertiary [&::-webkit-search-cancel-button]:hidden"
        />
        {query ? (
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={() => {
              setQuery('');
              focusWithoutKeyboard(inputRef.current);
            }}
            aria-label={t('clear')}
            className="grid size-11 shrink-0 animate-fade-in cursor-pointer place-items-center rounded-full text-icon focus-visible:shadow-focus focus-visible:outline-none"
          >
            <ShellIcon name="x" size={18} />
          </button>
        ) : null}
      </div>
      <SearchResults
        listId={listId}
        results={search.results}
        query={search.query}
        status={search.status}
        onRetry={search.retry}
        onChoose={() => undefined}
        renderSectionFooter={(section) => {
          const cursor = isRemote(section) ? search.cursors[section] : undefined;
          return cursor && isRemote(section) ? (
            <SectionMore
              key={`${search.query}-${cursor}`}
              listId={listId}
              query={search.query}
              type={section}
              cursor={cursor}
            />
          ) : null;
        }}
        density="page"
      />
    </section>
  );
}

const isRemote = (section: SearchSection): section is RemoteSearchType =>
  (REMOTE_SEARCH_TYPES as readonly string[]).includes(section);

type SectionMoreProps = {
  listId: string;
  query: string;
  type: RemoteSearchType;
  cursor: string;
};

/** "Show more" under a server section: the next results of that section only. */
function SectionMore({ listId, query, type, cursor }: SectionMoreProps) {
  const t = useTranslations('Shell.Search');
  const [isAsked, setIsAsked] = useState(false);
  const more = useSearchSectionMore(query, type, cursor, isAsked);
  const canAsk = !isAsked || more.hasMore;
  return (
    <>
      {more.results.map((result) => (
        <SearchRow
          key={result.id}
          listId={listId}
          result={result}
          query={query}
          onChoose={() => undefined}
          density="page"
        />
      ))}
      {more.isError ? (
        <p role="alert" className="py-2 text-body-sm text-fg-secondary">
          {t('showMoreError')}
        </p>
      ) : null}
      {canAsk || more.isError ? (
        <button
          type="button"
          disabled={more.isLoading}
          aria-busy={more.isLoading}
          onClick={() => (isAsked ? more.loadMore() : setIsAsked(true))}
          className="min-h-11 cursor-pointer self-start rounded-md px-2 text-body-md font-medium text-link transition-transform duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.97] disabled:cursor-default disabled:text-fg-tertiary"
        >
          {t('showMore')}
        </button>
      ) : null}
    </>
  );
}
