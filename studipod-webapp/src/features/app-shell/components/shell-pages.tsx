'use client';

import { useTranslations } from 'next-intl';
import { useId, useRef, useState } from 'react';

import { cn } from '@/lib/utilities/cn';

import { searchResults } from '../lib/search';
import { useShellData } from '../lib/shell-data';
import { NotificationsList } from './notifications-list';
import { SearchResults } from './search-results';
import { ShellIcon } from './shell-icon';

/**
 * Notifications page: the phone destination of the bell (design "Mobile / Notifications"),
 * full-bleed under the Back bar. On larger screens the same list sits in a card, for the
 * dropdown's "View all notifications".
 */
export function NotificationsPage() {
  const t = useTranslations('Shell.Notifications');
  const { notifications } = useShellData();
  return (
    <section
      aria-labelledby="notifications-title"
      className="flex animate-fade-in flex-col bg-surface md:overflow-hidden md:rounded-xl md:border md:border-line"
    >
      <h1
        id="notifications-title"
        className="sr-only md:not-sr-only md:px-5 md:pt-5 md:pb-3 md:text-h3 md:font-semibold md:text-fg"
      >
        {t('title')}
      </h1>
      <NotificationsList notifications={notifications} className="pt-3 md:pt-0" />
    </section>
  );
}

/**
 * Search page: the phone destination of the top-bar search (design "Mobile / Search"). The
 * field is focused on arrival; results group by Partners, Groups, Resources and Actions.
 */
export function SearchPage() {
  const t = useTranslations('Shell.Search');
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState('');
  const results = searchResults(query);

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
          // The page exists to search: the field takes focus as it opens.
          autoFocus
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
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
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
        results={results}
        query={query}
        onChoose={() => undefined}
        density="page"
      />
    </section>
  );
}
