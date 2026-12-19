'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Fragment, useState, type ReactNode } from 'react';

import { ShimmerBone } from '@/features/feed/components/home/feed-skeleton';
import { cn } from '@/lib/utilities/cn';

import {
  highlightParts,
  SEARCH_SECTIONS,
  type SearchResult,
  type SearchSection,
} from '../lib/search';
import type { SearchStatus } from '../lib/use-global-search';
import { Avatar } from './avatar';
import { ShellIcon } from './shell-icon';

export const OVERLINE =
  'text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase';

type Density = 'palette' | 'page';

type SearchResultsProps = {
  listId: string;
  results: readonly SearchResult[];
  query: string;
  status?: SearchStatus;
  /** Keyboard-highlighted row (palette only). */
  activeId?: string | null;
  onHover?: (id: string) => void;
  onChoose: () => void;
  onRetry?: () => void;
  /** Under a section (the Search page's "Show more"). */
  renderSectionFooter?: (section: SearchSection) => ReactNode;
  /** Palette rows are 40px with 28px avatars; the phone page uses 48px rows and 32px avatars. */
  density: Density;
};

/** What matched stands out in the label (plain text stays text, so names read as one). */
export function Highlighted({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightParts(text, query).map((part, index) =>
        part.isMatch ? (
          <mark key={index} className="bg-transparent font-semibold text-inherit">
            {part.text}
          </mark>
        ) : (
          <Fragment key={index}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

type SearchRowProps = {
  listId: string;
  result: SearchResult;
  query: string;
  isActive?: boolean;
  onHover?: (id: string) => void;
  onChoose: () => void;
  density: Density;
};

/** One result: a link with the photo or icon, the label and a muted detail. */
export function SearchRow({
  listId,
  result,
  query,
  isActive = false,
  onHover,
  onChoose,
  density,
}: SearchRowProps) {
  const isPalette = density === 'palette';
  return (
    <Link
      id={`${listId}-${result.id}`}
      href={result.href}
      role={isPalette ? 'option' : undefined}
      aria-selected={isPalette ? isActive : undefined}
      tabIndex={isPalette ? -1 : undefined}
      onClick={onChoose}
      onPointerMove={() => onHover?.(result.id)}
      className={cn(
        'flex min-w-0 items-center gap-3 rounded-md text-body-md transition-colors duration-100 ease-out',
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
      <span className="min-w-0 flex-1 truncate">
        <Highlighted text={result.label} query={query} />
        {result.subtitle ? (
          <>
            {' · '}
            <span className={isActive ? 'text-info-fg' : 'text-fg-tertiary'}>
              {result.subtitle}
            </span>
          </>
        ) : null}
      </span>
      {result.thumbnailUrl ? (
        <Thumbnail url={result.thumbnailUrl} size={isPalette ? 28 : 32} />
      ) : null}
      {isActive ? (
        <span aria-hidden className="font-medium text-info-fg">
          ↵
        </span>
      ) : null}
    </Link>
  );
}

/** A post's photo or a reel's cover, small and square; nothing when it fails to load. */
function Thumbnail({ url, size }: { url: string; size: 28 | 32 }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (url === failedUrl) return null;
  return (
    // A short-lived signed link from private storage, already sized by the backend.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      aria-hidden
      loading="lazy"
      onError={() => setFailedUrl(url)}
      className={cn(
        'shrink-0 rounded-sm bg-subtle object-cover',
        size === 28 ? 'size-7' : 'size-8',
      )}
    />
  );
}

const BONE_WIDTHS = ['w-3/5', 'w-2/5', 'w-1/2'] as const;

/** Rows standing in for results on their way: a soft band crosses them (no fading). */
function SearchSkeleton({ density }: { density: Density }) {
  const t = useTranslations('Shell.Search');
  const isPalette = density === 'palette';
  return (
    <div role="status" aria-busy="true" className="flex flex-col">
      <span className="sr-only">{t('loading')}</span>
      {BONE_WIDTHS.map((width) => (
        <div
          key={width}
          aria-hidden
          className={cn('flex items-center gap-3', isPalette ? 'h-10 px-3' : 'h-12')}
        >
          <ShimmerBone className={cn('shrink-0 rounded-full', isPalette ? 'size-7' : 'size-8')} />
          <ShimmerBone className={cn('h-3 rounded-sm', width)} />
        </div>
      ))}
    </div>
  );
}

function Hint({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="animate-enter px-5 py-8 text-center text-body-md text-fg-secondary">
      {children}
    </p>
  );
}

function SearchError({ onRetry, compact }: { onRetry?: () => void; compact: boolean }) {
  const t = useTranslations('Shell.Search');
  return (
    <div
      role="alert"
      className={cn(
        'flex animate-enter flex-wrap items-center gap-2 rounded-md text-body-sm text-fg-secondary',
        compact ? 'mx-1 my-1 justify-between bg-subtle px-3 py-1' : 'flex-col px-5 py-8',
      )}
    >
      <span>{t('error')}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-11 cursor-pointer rounded-md px-3 font-medium text-link focus-visible:shadow-focus focus-visible:outline-none"
        >
          {t('retry')}
        </button>
      ) : null}
    </div>
  );
}

/**
 * Grouped search results: People, Posts, Exams, Groups, Sessions, Chats, then Pages, Help articles
 * and Actions. Each row is a link. Shows a hint before 2 characters, skeleton rows while the
 * server answers, and a way to try again when it can't.
 */
export function SearchResults({
  listId,
  results,
  query,
  status = 'ready',
  activeId,
  onHover,
  onChoose,
  onRetry,
  renderSectionFooter,
  density,
}: SearchResultsProps) {
  const t = useTranslations('Shell.Search');
  const isPalette = density === 'palette';

  if (status === 'idle') return <Hint>{t('idleHint')}</Hint>;
  if (status === 'short') return <Hint>{t('shortHint')}</Hint>;
  if (results.length === 0) {
    if (status === 'loading') return <SearchSkeleton density={density} />;
    if (status === 'error') return <SearchError onRetry={onRetry} compact={false} />;
    return <Hint>{t('noResults', { query: query.trim() })}</Hint>;
  }

  return (
    <div
      id={listId}
      role={isPalette ? 'listbox' : 'region'}
      aria-label={t('resultsLabel')}
      className="flex flex-col gap-1"
    >
      {status === 'loading' ? <SearchSkeleton density={density} /> : null}
      {status === 'error' ? <SearchError onRetry={onRetry} compact /> : null}
      {SEARCH_SECTIONS.map((section) => {
        const rows = results.filter((result) => result.section === section);
        if (rows.length === 0) return null;
        const headingId = `${listId}-${section}`;
        return (
          <div
            key={section}
            role="group"
            aria-labelledby={headingId}
            className="flex animate-enter flex-col"
          >
            <p id={headingId} className={cn(OVERLINE, isPalette ? 'pt-2 pb-1 pl-3' : 'py-1')}>
              {t(`sections.${section}`)}
            </p>
            {rows.map((result) => (
              <SearchRow
                key={result.id}
                listId={listId}
                result={result}
                query={query}
                isActive={result.id === activeId}
                onHover={onHover}
                onChoose={onChoose}
                density={density}
              />
            ))}
            {renderSectionFooter?.(section)}
          </div>
        );
      })}
    </div>
  );
}
