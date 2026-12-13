'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { useDebouncedValue } from '@/features/onboarding/components/profession/use-debounced-value';

import type { PartnersOverview, SortOption } from '../../api/contract';
import { useDiscoverCount } from '../../hooks/use-partners';
import {
  discoverQuery,
  isAtStart,
  resetFilters,
  type DiscoverFilters,
} from '../../lib/discover-filters';
import { FilterFields } from './filter-fields';

/** Waits for a pause in ticking boxes before counting again. */
const COUNT_DELAY_MS = 250;

type FiltersDrawerProps = {
  open: boolean;
  filters: DiscoverFilters;
  /** What Reset goes back to: the main exam and the admin defaults. */
  defaults: DiscoverFilters;
  overview: PartnersOverview;
  /** The search and order in use: the count matches what Show will list. */
  search: string;
  sort: SortOption;
  onApply: (filters: DiscoverFilters) => void;
  onClose: () => void;
};

const ICON_BUTTON =
  'grid size-11 cursor-pointer place-items-center rounded-lg text-icon-strong transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none md:size-9';

/**
 * Filters below desktop (design "filters (panel)"): a 380px panel from the right edge on
 * tablet, a full screen on phones. Changes stay in a draft until "Show N candidates", so
 * the list behind doesn't jump while choosing; closing throws the draft away. Reset puts the
 * draft back to the starting filters (main exam and admin defaults) and is off while there.
 * "Show N candidates" counts the draft with the search and order in use.
 *
 * Motion: the panel slides in from the right (phones: from the bottom) over 260ms on the
 * drawer curve and leaves faster; reduced motion only fades.
 */
export function FiltersDrawer({
  open,
  filters,
  defaults,
  overview,
  search,
  sort,
  onApply,
  onClose,
}: FiltersDrawerProps) {
  const t = useTranslations('Partners');
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(filters);
  const [isClosing, setIsClosing] = useState(false);
  const canReset = !isAtStart(draft, defaults);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    setIsClosing(!open);
    // Each opening starts from the filters in use.
    if (open) setDraft(filters);
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (open) {
      if (!dialog.open) dialog.showModal();
      return undefined;
    }
    if (!dialog.open) return undefined;
    let cancelled = false;
    const animations = dialog.getAnimations?.() ?? [];
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (cancelled) return;
      dialog.close();
      setIsClosing(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const counted = useDebouncedValue(draft, COUNT_DELAY_MS);
  const countQuery = useDiscoverCount(open ? discoverQuery(counted, search, sort, 1) : null);
  const count = countQuery.data?.total;
  // The draft exam's languages and countries, so the menus fit the exam being chosen.
  const facets = countQuery.data?.facets ?? null;
  const isCounting = count === undefined || countQuery.isFetching || counted !== draft;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-closing={isClosing || undefined}
      className={cn(
        'backdrop:bg-overlay',
        'fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-canvas p-0 md:left-auto md:w-[380px] md:bg-surface md:shadow-elevation-xl',
        'open:animate-in open:ease-drawer open:animation-duration-260 open:slide-in-from-bottom md:open:slide-in-from-right',
        'open:backdrop:animate-in open:backdrop:animation-duration-200 open:backdrop:fade-in-0',
        'data-closing:animate-out data-closing:duration-180 data-closing:ease-out data-closing:fill-mode-forwards data-closing:slide-out-to-bottom md:data-closing:slide-out-to-right',
        'data-closing:backdrop:animate-out data-closing:backdrop:duration-150 data-closing:backdrop:fade-out-0',
        'motion-reduce:open:fade-in-0 motion-reduce:open:slide-in-from-bottom-0 motion-reduce:md:open:slide-in-from-right-0',
      )}
    >
      {open || isClosing ? (
        <div className="flex h-full flex-col">
          <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-2 md:h-16 md:px-5">
            <button
              type="button"
              onClick={onClose}
              aria-label={t('close')}
              className={cn(ICON_BUTTON, 'md:hidden')}
            >
              <ShellIcon name="chev-left" size={22} />
            </button>
            <h2 id={titleId} className="text-h4 font-semibold text-fg">
              {t('filters.title')}
            </h2>
            <button
              type="button"
              onClick={() => setDraft(resetFilters(defaults))}
              disabled={!canReset}
              aria-disabled={!canReset}
              className={cn(
                'ml-4 hidden h-9 rounded-md px-1 text-body-md font-medium transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none md:inline',
                canReset
                  ? 'cursor-pointer text-link hover:underline'
                  : 'cursor-not-allowed text-fg-disabled',
              )}
            >
              {t('filters.reset')}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('close')}
              className={cn(ICON_BUTTON, 'ml-auto hidden md:grid')}
            >
              <ShellIcon name="x" size={20} />
            </button>
          </header>

          <div className="flex-1 overflow-y-auto px-4 py-5 md:px-5">
            <FilterFields
              overview={overview}
              facets={facets}
              filters={draft}
              onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
            />
          </div>

          <footer className="flex shrink-0 gap-3 border-t border-line bg-surface px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] md:px-3">
            <Button
              variant="secondary"
              onClick={() => setDraft(resetFilters(defaults))}
              disabled={!canReset}
              aria-disabled={!canReset}
            >
              {t('filters.reset')}
            </Button>
            <Button
              className="flex-1"
              onClick={() => onApply(draft)}
              disabled={draft.exam === null || (!isCounting && count === 0)}
            >
              {draft.exam === null
                ? t('filters.chooseExamFirst')
                : isCounting
                  ? t('filters.showResults')
                  : t('filters.show', { count })}
            </Button>
          </footer>
        </div>
      ) : null}
    </dialog>
  );
}
