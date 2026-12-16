'use client';

import { ChevronRight, type LucideIcon } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

import { EmptyState, FULL_STATE_HEIGHT } from '@/components/shared/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const STAGGER_MS = 40;
/** Long lists (up to 100 exams) stop staggering after this many rows. */
const MAX_STAGGER_STEPS = 10;
/** Width of the designed desktop content column the table widths refer to. */
const TABLE_WIDTH_PX = 1112;

/**
 * Short fade and rise, staggered by `index` (capped, so row 100 doesn't wait
 * seconds); reduced motion turns it off globally.
 */
export function enter(index = 0): { className: string; style: CSSProperties } {
  return {
    className:
      'animate-in fade-in-0 slide-in-from-bottom-1 fill-mode-backwards animation-duration-300 ease-ui-out',
    style: { animationDelay: `${Math.min(index, MAX_STAGGER_STEPS) * STAGGER_MS}ms` },
  };
}

/** White card with a 16px radius; `title` is an H4 (optionally with a subtitle and an action). */
export function ProfileCard({
  title,
  subtitle,
  action,
  children,
  index = 0,
  className,
}: {
  title?: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  index?: number;
  className?: string;
}) {
  const motion = enter(index);
  return (
    <section
      aria-label={title}
      style={motion.style}
      className={cn(
        'flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm',
        motion.className,
        className,
      )}
    >
      {title ? (
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-h4 font-semibold text-fg">{title}</h2>
            {subtitle ? <p className="text-body-sm text-fg-secondary">{subtitle}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Label on the left, value on the right ("Country · Nigeria"). */
export function Facts({ rows }: { rows: ReadonlyArray<{ label: string; value: ReactNode }> }) {
  return (
    <dl className="flex flex-col gap-3">
      {rows.map((row) => (
        <div key={row.label} className="flex items-start justify-between gap-4">
          <dt className="shrink-0 text-body-sm text-fg-secondary">{row.label}</dt>
          <dd className="flex min-w-0 items-center justify-end gap-2 text-right text-body-sm font-medium break-words text-fg">
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export type ProfileTabKey =
  'profile' | 'exams' | 'activity' | 'matching' | 'sessions' | 'moderation' | 'support';

export const PROFILE_TABS: ReadonlyArray<{ key: ProfileTabKey; label: string }> = [
  { key: 'profile', label: 'Profile' },
  { key: 'exams', label: 'Exams' },
  { key: 'activity', label: 'Activity' },
  { key: 'moderation', label: 'Moderation' },
  { key: 'support', label: 'Support' },
];

/**
 * The views this administrator can open: Matching (matching.view) and Sessions
 * (bookings.view) sit after Activity, in that order.
 */
export function profileTabsFor({
  matching,
  sessions,
}: {
  matching: boolean;
  sessions: boolean;
}): ReadonlyArray<{ key: ProfileTabKey; label: string }> {
  return [
    ...PROFILE_TABS.slice(0, 3),
    ...(matching ? [{ key: 'matching' as const, label: 'Matching' }] : []),
    ...(sessions ? [{ key: 'sessions' as const, label: 'Sessions' }] : []),
    ...PROFILE_TABS.slice(3),
  ];
}

export const tabId = (key: ProfileTabKey) => `user-tab-${key}`;
export const panelId = (key: ProfileTabKey) => `user-panel-${key}`;

/**
 * The profile's views as a segmented bar on a white track. Phones scroll it
 * sideways and keep the selected view in sight. Arrow keys move between views.
 */
export function ProfileTabs({
  value,
  onChange,
  tabs = PROFILE_TABS,
}: {
  value: ProfileTabKey;
  onChange: (key: ProfileTabKey) => void;
  tabs?: ReadonlyArray<{ key: ProfileTabKey; label: string }>;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const selected = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    selected?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [value]);

  const move = (index: number) => {
    const next = tabs[(index + tabs.length) % tabs.length];
    if (!next) return;
    onChange(next.key);
    listRef.current?.querySelector<HTMLElement>(`#${tabId(next.key)}`)?.focus();
  };

  return (
    <div className="w-full [scrollbar-width:none] overflow-x-auto rounded-lg border border-line bg-surface shadow-elevation-sm md:w-auto lg:w-fit">
      <div
        ref={listRef}
        role="tablist"
        aria-label="User profile"
        className="flex min-w-max gap-0.5 p-1"
      >
        {tabs.map((tab, index) => {
          const isSelected = tab.key === value;
          return (
            <button
              key={tab.key}
              id={tabId(tab.key)}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={panelId(tab.key)}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onChange(tab.key)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowRight') move(index + 1);
                if (event.key === 'ArrowLeft') move(index - 1);
              }}
              className={cn(
                'h-8 shrink-0 rounded-md px-3 text-body-md font-medium whitespace-nowrap transition-colors duration-150',
                'focus-visible:shadow-focus focus-visible:outline-none',
                isSelected
                  ? 'bg-brand-soft text-fg drop-shadow-[0_1px_1px_rgb(15_23_42/0.05)]'
                  : 'text-fg-secondary hover:bg-subtle hover:text-fg',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** A card holding one empty, error or not-found state, centred in the space below. */
export function StateCard({
  icon,
  tone = 'neutral',
  title,
  description,
  actions,
}: {
  icon: LucideIcon;
  tone?: 'neutral' | 'danger';
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  const motion = enter();
  return (
    <section
      style={motion.style}
      className={cn(
        'flex items-center justify-center rounded-xl border border-line bg-surface px-5 pt-16 pb-20 shadow-elevation-sm',
        FULL_STATE_HEIGHT,
        tone === 'danger' && 'items-start lg:items-center',
        motion.className,
      )}
    >
      <EmptyState
        icon={icon}
        tone={tone}
        title={title}
        description={description}
        actions={actions}
      />
    </section>
  );
}

/** Two columns from 834px: the main column and a 340px side column (one column on phones). */
export function Columns({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-6">{main}</div>
      <div className="flex w-full shrink-0 flex-col gap-6 md:w-[340px]">{side}</div>
    </div>
  );
}

function SkeletonCard({ wide }: { wide: boolean }) {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm">
      <Skeleton className={cn('h-3 rounded-full', wide ? 'w-[140px]' : 'w-[120px]')} />
      <Skeleton className={cn('h-3 max-w-full rounded-full', wide ? 'w-[600px]' : 'w-[280px]')} />
      <Skeleton className={cn('h-3 max-w-full rounded-full', wide ? 'w-[600px]' : 'w-[280px]')} />
    </div>
  );
}

/** Placeholder for the Profile view while the profile loads. */
export function ProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading profile…">
      <Columns
        main={
          <>
            <SkeletonCard wide />
            <SkeletonCard wide />
          </>
        }
        side={
          <>
            <SkeletonCard wide={false} />
            <SkeletonCard wide={false} />
          </>
        }
      />
    </div>
  );
}

export type ProfileColumn<T> = {
  key: string;
  header: string;
  /** Designed width in px on the 1112px desktop table; leave one out to take the rest. */
  width?: number;
  cell: (row: T) => ReactNode;
};

/**
 * A list inside a profile card: title and subtitle, then a table from 1024px
 * and stacked cards (label and value per line) below. The first column is the
 * card title. Rows with an `href` open it and show a chevron.
 */
export function ProfileTable<T>({
  title,
  subtitle,
  columns,
  rows,
  rowKey,
  href,
  footer,
  id,
}: {
  /** For a control elsewhere (such as "Show all") that changes the rows. */
  id?: string;
  title: string;
  subtitle: string;
  columns: ReadonlyArray<ProfileColumn<T>>;
  rows: ReadonlyArray<T>;
  rowKey: (row: T) => string;
  href?: (row: T) => { href: Route; label: string };
  footer: ReactNode;
}) {
  const [first, ...rest] = columns;
  if (!first) return null;
  const motion = enter();
  return (
    <section
      id={id}
      aria-label={title}
      style={motion.style}
      className={cn(
        'overflow-hidden rounded-xl border border-line bg-surface shadow-elevation-sm',
        motion.className,
      )}
    >
      <div className="flex flex-col gap-0.5 px-5 py-4">
        <h2 className="text-h4 font-semibold text-fg">{title}</h2>
        <p className="text-body-sm text-fg-secondary">{subtitle}</p>
      </div>

      <table className="hidden w-full table-fixed border-collapse text-left lg:table">
        <thead className="border-y border-line bg-canvas">
          <tr>
            {columns.map((column, index) => (
              <th
                key={column.key}
                scope="col"
                style={
                  column.width
                    ? {
                        width: `${((column.width + (index === 0 ? 20 : 0)) / TABLE_WIDTH_PX) * 100}%`,
                      }
                    : undefined
                }
                className={cn(
                  'py-3 pr-3 text-overline font-semibold text-fg-secondary uppercase',
                  index === 0 && 'pl-5',
                )}
              >
                {column.header}
              </th>
            ))}
            {href ? (
              <th scope="col" className="w-[52px] pr-5">
                <span className="sr-only">Open</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => {
            const link = href?.(row);
            const rowMotion = enter(rowIndex);
            return (
              <tr
                key={rowKey(row)}
                style={rowMotion.style}
                className={cn(
                  'relative border-b border-line',
                  link && 'transition-colors hover:bg-canvas',
                  rowMotion.className,
                )}
              >
                {columns.map((column, index) => (
                  <td
                    key={column.key}
                    className={cn(
                      'h-[60px] py-3 pr-3 align-middle text-body-sm text-fg',
                      index === 0 && 'pl-5',
                    )}
                  >
                    {column.cell(row)}
                  </td>
                ))}
                {link ? (
                  <td className="pr-5 text-right">
                    <Link
                      href={link.href}
                      aria-label={link.label}
                      className="inline-grid size-8 place-items-center rounded-md text-icon after:absolute after:inset-0 hover:text-icon-strong focus-visible:shadow-focus focus-visible:outline-none"
                    >
                      <ChevronRight aria-hidden className="size-[18px]" />
                    </Link>
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>

      <ul aria-label={title} className="flex flex-col gap-2.5 border-t border-line p-3 lg:hidden">
        {rows.map((row, rowIndex) => {
          const link = href?.(row);
          const rowMotion = enter(rowIndex);
          return (
            <li
              key={rowKey(row)}
              style={rowMotion.style}
              className={cn(
                'relative flex flex-col gap-2 rounded-lg border border-line p-[14px]',
                rowMotion.className,
              )}
            >
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1 text-body-sm text-fg">{first.cell(row)}</div>
                {link ? (
                  <Link
                    href={link.href}
                    aria-label={link.label}
                    className="grid size-8 place-items-center rounded-md text-icon after:absolute after:inset-0 focus-visible:shadow-focus focus-visible:outline-none"
                  >
                    <ChevronRight aria-hidden className="size-[18px]" />
                  </Link>
                ) : null}
              </div>
              {rest.map((column) => (
                <div
                  key={column.key}
                  className="flex min-h-[18px] items-center justify-between gap-4"
                >
                  <span className="shrink-0 text-caption text-fg-tertiary">{column.header}</span>
                  <span className="flex min-w-0 justify-end text-right text-body-sm text-fg">
                    {column.cell(row)}
                  </span>
                </div>
              ))}
            </li>
          );
        })}
      </ul>

      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 text-caption text-fg-secondary">
        {footer}
      </div>
    </section>
  );
}

/** Name over a quieter second line ("IELTS Academic / British Council"). */
export function TwoLine({ primary, secondary }: { primary: ReactNode; secondary?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate text-body-sm font-medium text-fg">{primary}</span>
      {secondary ? (
        <span className="truncate text-caption text-fg-secondary">{secondary}</span>
      ) : null}
    </div>
  );
}
