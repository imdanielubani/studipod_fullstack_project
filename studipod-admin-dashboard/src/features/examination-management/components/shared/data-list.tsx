'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, type CSSProperties, type DragEvent, type ReactNode } from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/** Rows per page, as designed. */
export const PAGE_SIZE = 8;
const ROW_STAGGER_MS = 30;

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Width or alignment classes for the desktop table cell. */
  className?: string;
  /** Hidden from the phone and tablet card (for example when the title already shows it). */
  hideInCard?: boolean;
};

/** Entrance for a row: short fade and rise, staggered; reduced motion turns it off globally. */
function rowEnter(index: number): { className: string; style: CSSProperties } {
  return {
    className:
      'animate-in fade-in-0 slide-in-from-bottom-1 fill-mode-both duration-300 ease-ui-out',
    style: { animationDelay: `${Math.min(index, PAGE_SIZE) * ROW_STAGGER_MS}ms` },
  };
}

type DragHandlers = {
  draggable: boolean;
  onDragStart: (event: DragEvent) => void;
  onDragOver: (event: DragEvent) => void;
  onDrop: (event: DragEvent) => void;
  onDragEnd: () => void;
};

/**
 * The list inside a catalogue card: a table from 1024px, and stacked cards
 * (label and value per line) on tablets and phones. The first column is the
 * card title.
 */
export function DataList<T>({
  label,
  columns,
  rows,
  rowKey,
  menu,
  dragRow,
}: {
  label: string;
  columns: ReadonlyArray<Column<T>>;
  rows: ReadonlyArray<T>;
  rowKey: (row: T) => string;
  menu?: (row: T) => ReactNode;
  /** Makes rows draggable (desktop table only). */
  dragRow?: (row: T) => DragHandlers;
}) {
  const [title, ...rest] = columns;
  if (!title) return null;
  return (
    <>
      <div className="hidden lg:block">
        <table className="w-full table-fixed border-collapse text-left" aria-label={label}>
          <thead className="border-y border-line bg-canvas">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={cn(
                    'px-5 py-3 text-overline font-semibold text-fg-secondary uppercase',
                    column.className,
                  )}
                >
                  {column.header}
                </th>
              ))}
              <th scope="col" className="w-16 px-5">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const enter = rowEnter(index);
              const drag = dragRow?.(row);
              return (
                <tr
                  key={rowKey(row)}
                  {...drag}
                  style={enter.style}
                  className={cn(
                    'border-b border-line transition-colors hover:bg-canvas',
                    enter.className,
                  )}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cn(
                        'px-5 py-3 align-middle text-body-md text-fg',
                        column.className,
                      )}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                  <td className="px-5 py-3 text-right">{menu?.(row)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul aria-label={label} className="flex flex-col gap-3 px-4 pb-1 lg:hidden">
        {rows.map((row, index) => {
          const enter = rowEnter(index);
          return (
            <li
              key={rowKey(row)}
              style={enter.style}
              className={cn(
                'flex flex-col gap-2 rounded-lg border border-line p-4',
                enter.className,
              )}
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1 text-body-md text-fg">{title.cell(row)}</div>
                {menu?.(row)}
              </div>
              <dl className="flex flex-col gap-1.5">
                {rest
                  .filter((column) => !column.hideInCard)
                  .map((column) => (
                    <div
                      key={column.key}
                      className="flex items-center justify-between gap-4 text-body-sm"
                    >
                      <dt className="text-fg-secondary">{column.header}</dt>
                      <dd className="min-w-0 text-right text-fg">{column.cell(row)}</dd>
                    </div>
                  ))}
              </dl>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Name with a quiet second line ("ID gb-final-frca"). */
export function TwoLine({ primary, secondary }: { primary: ReactNode; secondary?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="truncate font-medium text-fg">{primary}</span>
      {secondary ? (
        <span className="truncate text-caption text-fg-secondary">{secondary}</span>
      ) : null}
    </div>
  );
}

/** Placeholder rows while a list loads. */
export function ListSkeleton({
  headers,
  rows = PAGE_SIZE,
}: {
  headers: ReadonlyArray<string>;
  rows?: number;
}) {
  return (
    <div role="status" aria-label="Loading">
      <div className="hidden lg:block">
        <div className="flex border-y border-line bg-canvas">
          {headers.map((header) => (
            <span
              key={header}
              className="flex-1 px-5 py-3 text-overline font-semibold text-fg-secondary uppercase"
            >
              {header}
            </span>
          ))}
          <span className="w-16" />
        </div>
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="flex border-b border-line">
            {headers.map((header) => (
              <span key={header} className="flex-1 px-5 py-5">
                <Skeleton className="h-3 w-3/5 rounded-full" />
              </span>
            ))}
            <span className="w-16" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3 px-4 lg:hidden">
        {Array.from({ length: 4 }, (_, row) => (
          <div key={row} className="flex flex-col gap-3 rounded-lg border border-line p-4">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

/** "Showing 1–8 of 46 exams" with page buttons; collapses long ranges with an ellipsis. */
export function Pagination({
  page,
  pageCount,
  onChange,
  summary,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
  summary: ReactNode;
}) {
  const pages = pageNumbers(page, pageCount);
  const button =
    'grid size-8 place-items-center rounded-md border border-line text-body-sm text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:pointer-events-none disabled:text-fg-disabled';
  return (
    <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-5">
      <p className="text-caption text-fg-secondary">{summary}</p>
      {pageCount > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => onChange(page - 1)}
            className={button}
          >
            <ChevronLeft aria-hidden className="size-4" />
          </button>
          {pages.map((item, index) =>
            item === 'gap' ? (
              <span
                key={`gap-${index}`}
                aria-hidden
                className="px-1 text-caption text-fg-secondary"
              >
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                aria-label={`Page ${item}`}
                aria-current={item === page ? 'page' : undefined}
                onClick={() => onChange(item)}
                className={cn(
                  button,
                  item === page && 'border-action bg-action text-on-brand hover:bg-action-hover',
                )}
              >
                {item}
              </button>
            ),
          )}
          <button
            type="button"
            aria-label="Next page"
            disabled={page >= pageCount}
            onClick={() => onChange(page + 1)}
            className={button}
          >
            <ChevronRight aria-hidden className="size-4" />
          </button>
        </nav>
      ) : null}
    </div>
  );
}

/** Page numbers to show: first, last, and the neighbours of the current page. */
export function pageNumbers(page: number, pageCount: number): Array<number | 'gap'> {
  const wanted = new Set([1, pageCount, page - 1, page, page + 1]);
  const numbers = [...wanted].filter((n) => n >= 1 && n <= pageCount).sort((a, b) => a - b);
  return numbers.flatMap((n, index) => {
    const previous = numbers[index - 1];
    return previous !== undefined && n - previous > 1 ? (['gap', n] as const) : [n];
  });
}

/** The rows of the current page. The page resets when the list's filters change. */
export function usePage<T>(items: ReadonlyArray<T>, resetKey: string) {
  const [state, setState] = useState({ page: 1, resetKey });
  const page = state.resetKey === resetKey ? state.page : 1;
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const start = (current - 1) * PAGE_SIZE;
  return {
    page: current,
    pageCount,
    rows: items.slice(start, start + PAGE_SIZE),
    from: items.length === 0 ? 0 : start + 1,
    to: Math.min(start + PAGE_SIZE, items.length),
    setPage: (next: number) => setState({ page: next, resetKey }),
  };
}
