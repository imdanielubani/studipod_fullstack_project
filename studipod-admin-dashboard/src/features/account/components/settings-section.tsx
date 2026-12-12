'use client';

import type { LucideIcon } from 'lucide-react';
import { useId, type CSSProperties, type ReactNode } from 'react';

import { IconCircle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/** Chrome of a stand-alone section; the same as the shared Card. */
const CARD = 'rounded-xl border border-line bg-surface shadow-elevation-sm';
/** Title column (280px) beside the controls from 1024px; stacked below. */
const GRID = 'grid gap-5 p-6 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)] lg:gap-8';

type SettingsSectionProps = {
  title: string;
  /** One line under the title saying what the section is for. */
  description: ReactNode;
  icon?: LucideIcon;
  /** Shown beside the title, for example an "Updated" badge. */
  badge?: ReactNode;
  /** Shown under the description, for example a link or a secondary action. */
  action?: ReactNode;
  /**
   * `card` (default) draws its own card. `inset` sits inside a shared card with
   * other sections and draws no chrome of its own.
   */
  variant?: 'card' | 'inset';
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
};

/**
 * A settings section: title and description on the left, the controls on the
 * right. Labelled by its title, so assistive technology lists it as a region.
 */
export function SettingsSection({
  title,
  description,
  icon,
  badge,
  action,
  variant = 'card',
  className,
  style,
  children,
}: SettingsSectionProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      style={style}
      className={cn(GRID, variant === 'card' && CARD, className)}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex min-w-0 items-start gap-3">
          {icon ? <IconCircle icon={icon} /> : null}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={titleId} className="text-h4 font-semibold text-fg">
                {title}
              </h2>
              {badge}
            </div>
            <p className="text-body-sm text-fg-secondary">{description}</p>
          </div>
        </div>
        {/* Full width under the title on phones; lined up with the title text from 1024px. */}
        {action ? <div className={cn('flex min-w-0', icon && 'lg:pl-12')}>{action}</div> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** Placeholder for a settings section while its data loads. */
export function SettingsSectionSkeleton({
  variant = 'card',
  className,
  children,
}: {
  variant?: 'card' | 'inset';
  className?: string;
  children: ReactNode;
}) {
  return (
    <div aria-hidden className={cn(GRID, variant === 'card' && CARD, className)}>
      <div className="flex items-start gap-3">
        <Skeleton className="size-9 shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-2.5 w-52 max-w-full" />
        </div>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Placeholder rows for a list (devices, activity). */
export function ListSkeleton({ rows }: { rows: number }) {
  return (
    <ul aria-hidden>
      {Array.from({ length: rows }, (_, row) => (
        <li
          key={row}
          className="flex items-center gap-4 border-t border-line py-3 first:border-t-0 first:pt-0"
        >
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3 w-36 max-w-full" />
            <Skeleton className="h-2.5 w-48 max-w-full" />
          </div>
          <Skeleton className="h-2.5 w-14" />
        </li>
      ))}
    </ul>
  );
}
