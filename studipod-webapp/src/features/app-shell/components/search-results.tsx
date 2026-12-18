'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

import { SEARCH_SECTIONS, type SearchResult } from '../lib/search';
import { Avatar } from './avatar';
import { ShellIcon } from './shell-icon';

export const OVERLINE =
  'text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase';

type SearchResultsProps = {
  listId: string;
  results: readonly SearchResult[];
  query: string;
  /** Keyboard-highlighted row (palette only). */
  activeId?: string | null;
  onHover?: (id: string) => void;
  onChoose: () => void;
  /** Palette rows are 40px with 28px avatars; the phone page uses 48px rows and 32px avatars. */
  density: 'palette' | 'page';
};

/** Grouped search results: Partners, Groups, Resources, Actions. Each row is a link. */
export function SearchResults({
  listId,
  results,
  query,
  activeId,
  onHover,
  onChoose,
  density,
}: SearchResultsProps) {
  const t = useTranslations('Shell.Search');
  const isPalette = density === 'palette';

  if (results.length === 0) {
    return (
      <p
        role="status"
        className="animate-fade-in px-5 py-8 text-center text-body-md text-fg-secondary"
      >
        {t('noResults', { query: query.trim() })}
      </p>
    );
  }

  return (
    <div
      id={listId}
      role={isPalette ? 'listbox' : 'region'}
      aria-label={t('resultsLabel')}
      className="flex flex-col gap-1"
    >
      {SEARCH_SECTIONS.map((section) => {
        const rows = results.filter((result) => result.section === section);
        if (rows.length === 0) return null;
        const headingId = `${listId}-${section}`;
        return (
          <div key={section} role="group" aria-labelledby={headingId} className="flex flex-col">
            <p id={headingId} className={cn(OVERLINE, isPalette ? 'pt-2 pb-1 pl-3' : 'py-1')}>
              {t(`sections.${section}`)}
            </p>
            {rows.map((result) => {
              const isActive = result.id === activeId;
              return (
                <Link
                  key={result.id}
                  id={`${listId}-${result.id}`}
                  href={result.href}
                  role={isPalette ? 'option' : undefined}
                  aria-selected={isPalette ? isActive : undefined}
                  tabIndex={isPalette ? -1 : undefined}
                  onClick={onChoose}
                  onPointerMove={() => onHover?.(result.id)}
                  className={cn(
                    'flex items-center gap-3 rounded-md text-body-md transition-colors duration-100 ease-out',
                    'focus-visible:shadow-focus focus-visible:outline-none',
                    isPalette ? 'h-10 px-3 py-2' : 'h-12 hover:bg-subtle',
                    isActive ? 'bg-brand-soft text-info-fg' : 'text-fg',
                  )}
                >
                  {result.avatar ? (
                    <Avatar
                      initials={result.avatar.initials}
                      tone={result.avatar.tone}
                      photoUrl={result.avatar.photoUrl}
                      size={isPalette ? 28 : 32}
                    />
                  ) : result.icon ? (
                    <ShellIcon
                      name={result.icon}
                      size={isPalette ? 18 : 20}
                      className={isActive ? 'text-icon-brand' : 'text-icon'}
                    />
                  ) : null}
                  <span className="flex-1 truncate">{result.label}</span>
                  {isActive ? (
                    <span aria-hidden className="font-medium text-info-fg">
                      ↵
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
