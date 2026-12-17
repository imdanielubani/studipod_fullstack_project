'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { cn } from '@/lib/utilities/cn';

import { FEED_ROUTES } from '../../lib/feed-routes';
import { SuggestionCard, SuggestionRow } from './follow-button';
import { SUGGESTION_SOURCES } from './people-logic';
import { useSuggestions } from './use-suggestions';

/** How many people each group shows in the rail, and how many cards the strip shows. */
const RAIL_PER_GROUP = 3;
const STRIP_MAX = 8;

const OVERLINE = 'text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase';

function SeeAllLink() {
  const t = useTranslations('Feed.Suggested');
  return (
    <Link
      href={FEED_ROUTES.suggested}
      aria-label={t('seeAllLabel')}
      className="shrink-0 rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
    >
      {t('seeAll')}
    </Link>
  );
}

/**
 * Suggestions rail (design "Feed/Suggestions rail"): the desktop right-column card. Why
 * these people, then up to three from your study partners' circles and three from all of
 * StudiPod, each with Follow. Nothing to suggest: the card isn't shown.
 */
export function SuggestionsRail({ className }: { className?: string }) {
  const t = useTranslations('Feed.Suggested');
  const titleId = useId();
  const suggestions = useSuggestions();
  const groups = SUGGESTION_SOURCES.filter((source) => suggestions[source].length > 0);
  if (groups.length === 0) return null;

  return (
    <section
      aria-labelledby={titleId}
      className={cn('flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4', className)}
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-body-md font-semibold text-fg">
            {t('title')}
          </h2>
          <SeeAllLink />
        </div>
        <p className="text-body-sm text-fg-secondary">{t('railBody')}</p>
      </div>
      {groups.map((source) => (
        <div key={source} className="flex flex-col gap-3.5">
          <h3 className={OVERLINE}>{t(`groups.${source}`)}</h3>
          <ul className="flex enter-stagger flex-col gap-1.5">
            {suggestions[source].slice(0, RAIL_PER_GROUP).map((person) => (
              <li key={person.id}>
                <SuggestionRow person={person} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/**
 * Suggestions strip (design "Feed/Suggestions strip"): on tablets and phones, a row of
 * suggestion cards you swipe through (or scroll with the keyboard), with See all.
 */
export function SuggestionsStrip({ className }: { className?: string }) {
  const t = useTranslations('Feed.Suggested');
  const titleId = useId();
  const suggestions = useSuggestions();
  const people = [...suggestions.partners, ...suggestions.everyone].slice(0, STRIP_MAX);
  if (people.length === 0) return null;

  return (
    <section aria-labelledby={titleId} className={cn('flex flex-col gap-3', className)}>
      <div className="flex items-center justify-between gap-3 px-4 md:px-0">
        <h2 id={titleId} className="text-body-md font-semibold text-fg">
          {t('title')}
        </h2>
        <SeeAllLink />
      </div>
      <ul
        aria-label={t('swipeHint')}
        tabIndex={0}
        className={cn(
          'scrollbar-none flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 md:px-0',
          'scroll-px-4 focus-visible:shadow-focus focus-visible:outline-none md:scroll-px-0',
        )}
      >
        {people.map((person) => (
          <li key={person.id} className="w-[164px] shrink-0 animate-enter snap-start">
            <SuggestionCard person={person} className="h-full" />
          </li>
        ))}
      </ul>
    </section>
  );
}
