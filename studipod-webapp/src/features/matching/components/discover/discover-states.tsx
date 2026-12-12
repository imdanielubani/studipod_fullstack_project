'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { Bone } from '@/features/app-shell/components/page-states';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { CARD } from '../partner-bits';

const PANEL = cn(
  CARD,
  'flex min-h-[420px] flex-col items-center justify-center gap-4 px-4 py-10 text-center md:min-h-[320px] md:px-10',
);

export type WideningSuggestion = { id: string; label: string; count: number; apply: () => void };

type DiscoverEmptyProps = {
  suggestions: readonly WideningSuggestion[];
  onClear: () => void;
};

/**
 * No results (design "no results (empty)"): each suggestion loosens one filter and says
 * how many candidates it would bring back; Clear all filters starts over.
 */
export function DiscoverEmpty({ suggestions, onClear }: DiscoverEmptyProps) {
  const t = useTranslations('Partners.empty');
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={cn(PANEL, 'animate-pop')}>
      <span
        aria-hidden
        className="grid size-[52px] place-items-center rounded-full bg-brand-soft text-icon-brand"
      >
        <ShellIcon name="search-user" size={22} />
      </span>
      <h2 id={titleId} className="text-h4 font-semibold text-fg">
        {t('subtitle')}
      </h2>
      {suggestions.length > 0 ? (
        <ul className="flex w-full max-w-[420px] enter-stagger flex-col gap-2">
          {suggestions.map((suggestion) => (
            <li key={suggestion.id}>
              <button
                type="button"
                onClick={suggestion.apply}
                className={cn(
                  'flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-line bg-canvas px-3 py-2 text-left',
                  'transition-[border-color,background-color,transform] duration-150 ease-out hover:border-line-strong hover:bg-subtle active:scale-[0.99]',
                  'focus-visible:shadow-focus focus-visible:outline-none',
                )}
              >
                <span className="text-body-sm text-fg">{suggestion.label}</span>
                <span className="shrink-0 text-caption text-link">
                  {t('candidates', { count: suggestion.count })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <Button
        variant="secondary"
        size="md"
        onClick={onClear}
        className="h-11 w-full max-w-[420px] md:h-10 md:w-auto"
      >
        {t('clear')}
      </Button>
    </section>
  );
}

/** Couldn't load (design "couldn’t load (error)"): announced; the filters are kept. */
/** Shown in place of the list after Reset, until an exam is chosen in the filters. */
export function DiscoverChooseExam() {
  const t = useTranslations('Partners.chooseExam');
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={cn(PANEL, 'animate-pop')}>
      <span
        aria-hidden
        className="grid size-[52px] place-items-center rounded-full bg-brand-soft text-icon-brand"
      >
        <ShellIcon name="book" size={22} />
      </span>
      <h2 id={titleId} className="text-h4 font-semibold text-fg">
        {t('title')}
      </h2>
      <p className="max-w-[360px] text-body-sm text-fg-secondary">{t('body')}</p>
    </section>
  );
}

type DiscoverErrorProps = {
  onRetry: () => void;
  isRetrying?: boolean;
  /** Shown for support; left out when the request never reached the server. */
  reference: string;
};

export function DiscoverError({ onRetry, isRetrying = false, reference }: DiscoverErrorProps) {
  const t = useTranslations('Partners.error');
  const titleId = useId();
  return (
    <section
      role="alert"
      aria-labelledby={titleId}
      className={cn(PANEL, 'animate-pop md:min-h-[380px]')}
    >
      <span
        aria-hidden
        className="grid size-[52px] place-items-center rounded-full bg-danger-bg text-icon-danger"
      >
        <ShellIcon name="alert" size={22} />
      </span>
      <h2 id={titleId} className="text-h3 font-semibold text-fg">
        {t('title')}
      </h2>
      <p className="max-w-[420px] text-body-md text-fg-secondary">{t('body')}</p>
      <Button
        size="md"
        onClick={onRetry}
        isLoading={isRetrying}
        loadingLabel={t('retrying')}
        className="h-11 md:h-10"
      >
        <ShellIcon name="refresh" size={16} />
        {t('retry')}
      </Button>
      {reference ? (
        <p className="text-caption text-fg-tertiary">{t('reference', { reference })}</p>
      ) : null}
    </section>
  );
}

function CardBone() {
  return (
    <div className={cn(CARD, 'flex flex-col gap-3 p-4')}>
      <div className="flex items-center gap-3">
        <Bone className="size-11 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Bone className="h-3.5 w-24" />
          <Bone className="h-2.5 w-36" />
        </div>
      </div>
      <Bone className="h-5 w-20 rounded-full" />
      <Bone className="h-2.5 w-4/5" />
      <Bone className="h-2.5 w-3/5" />
      <Bone className="h-2.5 w-2/3" />
      <Bone className="h-9 w-full rounded-lg" />
    </div>
  );
}

/** Loading (design "loading"): card skeletons in the grid's shape. */
export function CandidateGridSkeleton({ className }: { className: string }) {
  return (
    <div aria-hidden className={className}>
      {Array.from({ length: 6 }, (_, index) => (
        <CardBone key={index} />
      ))}
    </div>
  );
}

/** Whole-page skeleton for the route: title, tabs, toolbar and the card grid. */
export function PartnersSkeleton() {
  const t = useTranslations('Partners.discover');
  return (
    <div role="status" aria-busy="true" className="@container/results flex flex-col gap-4 md:gap-6">
      <span className="sr-only">{t('loading')}</span>
      <div className="hidden flex-col gap-2 md:flex">
        <Bone className="h-8 w-56" />
        <Bone className="h-4 w-[460px] max-w-full" />
      </div>
      <Bone className="h-11 w-full rounded-xl md:w-80" />
      <Bone className="h-11 w-full rounded-[10px]" />
      <Bone className="h-5 w-48" />
      <CandidateGridSkeleton className="grid grid-cols-1 gap-4 md:gap-5 @min-[560px]/results:grid-cols-2 @min-[760px]/results:grid-cols-3" />
    </div>
  );
}
