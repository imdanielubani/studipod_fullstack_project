'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { useFeedStore } from '../../lib/feed-store';
import { isPersonName } from './people-logic';

const ROW =
  'flex min-w-0 flex-1 cursor-pointer max-md:min-h-10 items-center gap-3 rounded-md py-2 text-left text-body-md text-fg transition-colors duration-150 ease-out hover:text-link focus-visible:shadow-focus focus-visible:outline-none';

/**
 * Recent searches (design "Search, recent searches"): newest first, a person icon for a
 * name and a clock for anything else, each with ×, and Clear all. None yet: "No recent
 * searches" (design "Search, no recent searches").
 */
export function RecentSearches({ onSearch }: { onSearch: (query: string) => void }) {
  const t = useTranslations('Feed.Search');
  const titleId = useId();
  const recent = useFeedStore((state) => state.recentSearches);
  const remove = useFeedStore((state) => state.removeRecentSearch);
  const clear = useFeedStore((state) => state.clearRecentSearches);

  if (recent.length === 0) {
    return (
      // Phones: a card filling the screen down to the tab bar (design "Search, no recent searches").
      <div className="flex min-h-[240px] animate-enter flex-col items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-6 py-10 text-center max-md:mt-3.5 max-md:h-[calc(100dvh-149px-env(safe-area-inset-bottom))] md:min-h-[280px]">
        <span
          aria-hidden
          className="mb-1 grid size-16 place-items-center rounded-full border-2 border-fg text-fg"
        >
          <ShellIcon name="search" size={24} />
        </span>
        <h2 className="text-h4 font-semibold text-fg">{t('noRecentTitle')}</h2>
        <p className="max-w-[520px] text-body-sm text-fg-secondary">{t('noRecentBody')}</p>
      </div>
    );
  }

  return (
    <section
      aria-labelledby={titleId}
      className="flex animate-enter flex-col gap-1 max-md:mt-3.5 md:rounded-2xl md:border md:border-line md:bg-surface md:px-5 md:py-4"
    >
      <div className="flex items-center justify-between gap-3 pb-1">
        <h2 id={titleId} className="text-h4 font-semibold text-fg">
          {t('recent')}
        </h2>
        <button
          type="button"
          onClick={clear}
          className="cursor-pointer rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {t('clearAll')}
        </button>
      </div>
      <ul aria-labelledby={titleId} className="flex enter-stagger flex-col max-md:gap-1">
        {recent.map((entry) => (
          <li key={entry} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSearch(entry)}
              aria-label={t('searchFor', { query: entry })}
              className={ROW}
            >
              <ShellIcon
                name={isPersonName(entry) ? 'user' : 'clock'}
                size={18}
                className="text-icon-strong"
              />
              <span className="truncate">{entry}</span>
            </button>
            <button
              type="button"
              onClick={() => remove(entry)}
              aria-label={t('removeRecent', { query: entry })}
              className={cn(
                'grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-icon-strong',
                'transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none',
              )}
            >
              <ShellIcon name="x" size={16} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
