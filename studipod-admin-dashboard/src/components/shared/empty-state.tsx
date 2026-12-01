import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

type EmptyStateProps = {
  icon: LucideIcon;
  /** Error = a request failed (retry + reference); neutral = nothing to show yet. */
  tone?: 'neutral' | 'danger';
  title: string;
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
        <span
          className={cn(
            'grid size-14 place-items-center rounded-full',
            tone === 'danger' ? 'bg-danger-bg text-icon-danger' : 'bg-subtle text-icon',
          )}
        >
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
