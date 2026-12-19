'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useState } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import {
  articleHref,
  HELP_CONTACT,
  searchHref,
  type ArticleText,
  type HelpArticleId,
} from '../../lib/help-articles';
import { useSupportTicketsStore } from '../../lib/support-tickets-store';

/** Home with its intro replaying, for "Take the tour again". */
export const TOUR_HREF = `${SHELL_ROUTES.home}?preview=tour` as Route;

/** The text of an article, from the Help messages. */
export function useArticleText(): (id: HelpArticleId) => ArticleText {
  const t = useTranslations('Help.articles');
  return (id) => ({
    title: t(`${id}.title`),
    summary: t(`${id}.summary`),
    sections: t.raw(`${id}.sections`) as ArticleText['sections'],
  });
}

/** Search help: a 48px field with the search icon; Enter opens the results. */
export function HelpSearch({ initialQuery = '' }: { initialQuery?: string }) {
  const t = useTranslations('Help');
  const router = useRouter();
  const id = useId();
  const [query, setQuery] = useState(initialQuery);
  const isWide = useMediaQuery(TABLET_UP);

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        router.push(searchHref(query));
      }}
      className="relative flex items-center"
    >
      <label htmlFor={id} className="sr-only">
        {t('searchLabel')}
      </label>
      <ShellIcon
        name="search"
        size={18}
        className="pointer-events-none absolute left-4 text-icon"
      />
      <input
        id={id}
        type="search"
        enterKeyHint="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        // The hint with examples doesn't fit on phones.
        placeholder={isWide ? t('searchPlaceholder') : t('searchPlaceholderShort')}
        className={cn(
          'h-12 w-full rounded-xl border border-line-strong bg-surface pr-12 pl-11 text-body-md text-fg outline-none placeholder:text-fg-tertiary',
          'transition-[border-color,box-shadow] duration-150 ease-out focus:border-focus focus:shadow-focus',
          '[&::-webkit-search-cancel-button]:hidden',
        )}
      />
      {query ? (
        <button
          type="button"
          onClick={() => {
            setQuery('');
            router.push(searchHref(''));
          }}
          aria-label={t('clearSearch')}
          className="absolute right-2 grid size-9 cursor-pointer place-items-center rounded-full text-icon hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
        >
          <ShellIcon name="x" size={16} />
        </button>
      ) : null}
    </form>
  );
}

/** A link to an article, as listed under a topic or in Related. */
export function ArticleLink({ id, title }: { id: HelpArticleId; title: string }) {
  return (
    <Link
      href={articleHref(id)}
      className="group -mx-2 flex items-center gap-2 rounded-md px-2 py-1.5 text-body-md text-link transition-colors duration-150 ease-out hover:bg-brand-soft focus-visible:shadow-focus focus-visible:outline-none"
    >
      <ShellIcon name="book" size={16} className="shrink-0 text-icon-brand" />
      <span className="min-w-0 flex-1">{title}</span>
      <ShellIcon
        name="chev-right"
        size={16}
        className="shrink-0 opacity-0 transition-[opacity,transform] duration-150 ease-out group-hover:translate-x-0.5 group-hover:opacity-100 motion-reduce:transition-none"
      />
    </Link>
  );
}

/**
 * A small count on Contact support when support has replied to a ticket the candidate
 * hasn't opened yet ("2 new replies" to screen readers).
 */
function UnreadReplies() {
  const t = useTranslations('Help');
  const unread = useSupportTicketsStore((state) => state.unread);
  const loadSummary = useSupportTicketsStore((state) => state.loadSummary);
  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);
  if (unread <= 0) return null;
  return (
    <span className="ml-0.5 inline-flex h-5 min-w-5 animate-pop items-center justify-center rounded-full bg-surface px-1.5 text-caption font-semibold text-link tabular-nums">
      <span aria-hidden>{unread}</span>
      <span className="sr-only">{`, ${t('contactUnread', { count: unread })}`}</span>
    </span>
  );
}

/** "Still stuck?" with Contact support, and the status line. */
export function StillStuck() {
  const t = useTranslations('Help');
  const titleId = useId();
  return (
    <>
      <section
        aria-labelledby={titleId}
        className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 max-md:border-0 max-md:bg-transparent max-md:p-0 md:flex-row md:items-center md:p-5"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id={titleId} className="text-h4 font-semibold text-fg max-md:sr-only">
            {t('stuckTitle')}
          </h2>
          <p className="text-body-sm text-fg-secondary max-md:hidden">{t('stuckBody')}</p>
        </div>
        <Link
          href={HELP_CONTACT}
          className={cn(buttonVariants({ size: 'md' }), 'gap-1.5 max-md:h-12 max-md:w-full')}
        >
          <ShellIcon name="message" size={16} />
          {t('contact')}
          <UnreadReplies />
        </Link>
      </section>
      <p className="flex items-center justify-center gap-2 text-body-sm text-fg-secondary md:justify-start">
        <span aria-hidden className="relative flex size-2">
          <span className="absolute inset-0 rounded-full bg-success motion-safe:animate-ping motion-safe:[animation-duration:2s]" />
          <span className="relative size-2 rounded-full bg-success" />
        </span>
        <span className="md:hidden">{t('statusShort')}</span>
        <span className="max-md:hidden">{t('status')}</span>
      </p>
    </>
  );
}
