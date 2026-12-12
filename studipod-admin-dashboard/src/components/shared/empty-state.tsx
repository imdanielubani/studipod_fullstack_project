import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Height for a state that takes the place of a page's main content (a list, a form, a
 * report): it fills the screen below the page header, never shorter than 480px on larger
 * screens. Pair with `flex items-center justify-center` so the message sits in the middle.
 */
export const FULL_STATE_HEIGHT =
  'min-h-[max(24rem,calc(100dvh-18rem))] md:min-h-[max(30rem,calc(100dvh-22rem))]';

/**
 * Height for a state inside one section of a page that has others (a log under charts):
 * about the space a page of rows takes, so the section keeps its size.
 */
export const SECTION_STATE_HEIGHT = 'min-h-[24rem] md:min-h-[30rem]';

const TONES = {
  neutral: 'bg-subtle text-icon',
  brand: 'bg-brand-soft text-icon-brand',
  danger: 'bg-danger-bg text-icon-danger',
} as const;

type EmptyStateProps = {
  icon: LucideIcon;
  /**
   * Danger = a request failed (retry + reference); brand = nothing here yet,
   * with a way to add the first item; neutral = nothing matches.
   */
  tone?: 'neutral' | 'brand' | 'danger';
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
};

/**
 * Empty or error state inside a card: icon in a dashed ring, title, short
 * explanation and optional actions. Never shows sample data instead.
 */
export function EmptyState({
  icon: Icon,
  tone = 'neutral',
  title,
  description,
  actions,
  className,
}: EmptyStateProps) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : undefined}
      className={cn('mx-auto flex w-full max-w-[400px] flex-col items-center gap-4', className)}
    >
      <span
        aria-hidden
        className="grid size-24 place-items-center rounded-full border border-dashed border-line bg-canvas"
      >
        <span className={cn('grid size-14 place-items-center rounded-full', TONES[tone])}>
          <Icon className="size-7" />
        </span>
      </span>
      <div className="flex flex-col gap-1 text-center">
        <p className="text-h4 font-semibold text-fg">{title}</p>
        {description ? <p className="text-body-md text-fg-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap justify-center gap-3">{actions}</div> : null}
    </div>
  );
}
