'use client';

import { ChevronDown, ChevronUp } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** How many items a long list shows before "Show all". */
export const COLLAPSED_COUNT = 8;
/**
 * How many more items each "Show more" reveals. Candidates can have up to 1,000
 * exams, so a list never renders them all at once.
 */
export const PAGE_COUNT = 50;

const count = (value: number) => value.toLocaleString('en-GB');

/** Whether a list of this length gets "Show all" (one item over the limit just shows). */
export const isCollapsible = (total: number, limit: number = COLLAPSED_COUNT) => total > limit + 1;

/**
 * The items a list shows: all of a short list, else the first `shownCount` (never
 * fewer than `limit`).
 */
export function collapseItems<T>(
  items: readonly T[],
  shownCount: number,
  limit: number = COLLAPSED_COUNT,
): { visible: readonly T[]; hiddenCount: number } {
  if (!isCollapsible(items.length, limit)) return { visible: items, hiddenCount: 0 };
  const shown = Math.min(Math.max(shownCount, limit), items.length);
  return {
    visible: shown === items.length ? items : items.slice(0, shown),
    hiddenCount: items.length - shown,
  };
}

/** The count after "Show more": up to PAGE_COUNT more, never past the total. */
export const nextShownCount = (shown: number, total: number, page: number = PAGE_COUNT) =>
  Math.min(total, shown + page);

/** How many items a collapsible list shows, with "Show more" and "Show fewer". */
export function useShownCount(limit: number = COLLAPSED_COUNT) {
  const [shown, setShown] = useState(limit);
  return {
    shown,
    showMore: (total: number) => setShown((current) => nextShownCount(current, total)),
    showFewer: () => setShown(limit),
  };
}

const LINK_BUTTON =
  'inline-flex min-h-8 items-center gap-1 rounded-md px-1 text-body-sm font-medium text-link transition-colors hover:bg-brand-soft focus-visible:shadow-focus focus-visible:outline-none';

/**
 * Under a long list: "Show all 37" (or "Show 50 more" for very long lists, with
 * "Showing 58 of 1,000"), and "Show fewer" once it is open.
 */
export function ShowMoreControls({
  total,
  shown,
  limit = COLLAPSED_COUNT,
  onMore,
  onFewer,
  controls,
  className,
}: {
  total: number;
  shown: number;
  limit?: number;
  onMore: () => void;
  onFewer: () => void;
  /** The id of the list it changes. */
  controls: string;
  className?: string;
}) {
  if (!isCollapsible(total, limit)) return null;
  const visible = Math.min(Math.max(shown, limit), total);
  const isOpen = visible > limit;
  const next = nextShownCount(visible, total);
  const moreLabel =
    next >= total ? `Show all ${count(total)}` : `Show ${count(next - visible)} more`;
  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', className)}>
      {visible < total ? (
        <button
          type="button"
          onClick={onMore}
          aria-expanded={isOpen}
          aria-controls={controls}
          className={LINK_BUTTON}
        >
          {moreLabel}
          <ChevronDown aria-hidden className="size-4" />
        </button>
      ) : null}
      {isOpen ? (
        <button
          type="button"
          onClick={onFewer}
          aria-expanded
          aria-controls={controls}
          className={LINK_BUTTON}
        >
          Show fewer
          <ChevronUp aria-hidden className="size-4" />
        </button>
      ) : null}
      {total > PAGE_COUNT ? (
        <span className="text-caption text-fg-secondary tabular-nums" aria-live="polite">
          Showing {count(visible)} of {count(total)}
        </span>
      ) : null}
    </div>
  );
}

/**
 * A list that shows the first few items and "Show all" when it is long; very long
 * lists open PAGE_COUNT items at a time. Revealed items fade in (instantly with
 * reduced motion, via the global reduced-motion rule).
 */
export function CollapsibleList<T>({
  items,
  itemKey,
  renderItem,
  label,
  layout = 'stack',
  limit = COLLAPSED_COUNT,
  className,
  itemClassName,
}: {
  items: readonly T[];
  itemKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  /** Accessible name of the list. */
  label: string;
  /** "wrap" for chips in a row, "stack" for one item per line. */
  layout?: 'wrap' | 'stack';
  limit?: number;
  className?: string;
  itemClassName?: string;
}) {
  const id = useId();
  const { shown, showMore, showFewer } = useShownCount(limit);
  const { visible } = collapseItems(items, shown, limit);
  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      <ul
        id={id}
        aria-label={label}
        className={cn('flex min-w-0', layout === 'wrap' ? 'flex-wrap gap-1.5' : 'flex-col gap-2')}
      >
        {visible.map((item, index) => (
          <li
            key={itemKey(item)}
            className={cn(
              'min-w-0',
              index >= limit &&
                'animate-in ease-ui-out animation-duration-200 fill-mode-backwards slide-in-from-bottom-1',
              itemClassName,
            )}
          >
            {renderItem(item)}
          </li>
        ))}
      </ul>
      <ShowMoreControls
        total={items.length}
        shown={shown}
        limit={limit}
        onMore={() => showMore(items.length)}
        onFewer={showFewer}
        controls={id}
      />
    </div>
  );
}
