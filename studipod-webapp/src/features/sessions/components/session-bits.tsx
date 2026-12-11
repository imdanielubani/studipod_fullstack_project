import type { ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

/** Section labels ("TODAY", "SESSION DETAILS"): 11px semibold, 0.88px tracking, uppercase. */
export const OVERLINE =
  'text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase';

/** Cards and panels: white, 1px line, radius 16. */
export const CARD = 'rounded-2xl border border-line bg-surface';

/** The ⋯ button on a card: 32px outlined square on tablet and desktop, 44px touch on phones. */
export const MORE_BUTTON =
  'grid size-11 shrink-0 cursor-pointer place-items-center rounded-md border border-line-strong bg-surface text-icon-strong transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none md:size-8';

const BADGE_TONES = {
  success: 'bg-success-bg text-success-fg',
  brand: 'bg-info-bg text-info-fg',
  warning: 'bg-warning-bg text-warning-fg',
  danger: 'bg-danger-bg text-danger-fg',
  neutral: 'bg-subtle text-fg-secondary',
} as const;

export type BadgeTone = keyof typeof BADGE_TONES;

/** Status pill: "Confirmed", "Proposed · waiting for Rahul", "No-show". */
export function StatusBadge({
  tone,
  children,
  className,
}: {
  tone: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-caption font-medium whitespace-nowrap',
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/**
 * The calendar tile at the start of a card: weekday over day of the month, 52 by 56. Blue
 * for today's session, grey otherwise.
 */
export function DateTile({
  weekday,
  day,
  isHighlighted = false,
}: {
  weekday: string;
  day: number;
  isHighlighted?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex h-14 w-[52px] shrink-0 flex-col items-center justify-center rounded-md font-semibold',
        isHighlighted ? 'bg-brand-soft' : 'bg-subtle',
      )}
    >
      <span
        className={cn(
          'text-[11px] leading-4 tracking-[0.88px] uppercase',
          isHighlighted ? 'text-link' : 'text-fg-tertiary',
        )}
      >
        {weekday}
      </span>
      <span
        className={cn(
          'text-h3 leading-7 tracking-[-0.1px]',
          isHighlighted ? 'text-info-fg' : 'text-fg',
        )}
      >
        {day}
      </span>
    </span>
  );
}
