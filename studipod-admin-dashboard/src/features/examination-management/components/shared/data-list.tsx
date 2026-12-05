'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  useState,
  type CSSProperties,
  type DragEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/** Rows per page, as designed. */
export const PAGE_SIZE = 8;
const ROW_STAGGER_MS = 30;
/** Width of the designed desktop table (1440px screen) that column widths refer to. */
const TABLE_WIDTH_PX = 1110;
/** Row padding on each side of the table. */
const ROW_INSET_PX = 20;

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /**
   * Designed column width in px on the 1110px desktop table. Widths scale with
   * the table; leave one column without a width to take the rest.
   */
  width?: number;
  /** Alignment or number classes for the desktop table cell. */
  className?: string;
  /** Label on tablet and phone cards when it differs from the table header. */
  cardHeader?: string;
  /** Card value (or the card title for the first column) when it differs from the table cell. */
  cardCell?: (row: T) => ReactNode;
  /** Hidden from tablet and phone cards (for example when the title already shows it). */
  hideInCard?: boolean;
  /** Hidden from phone cards only. */
  hideOnPhone?: boolean;
};

/** Header label and width of a column, enough to draw the table header and skeleton. */
export type ColumnShape = Pick<Column<never>, 'header' | 'width'>;

function columnStyle(column: ColumnShape, index: number): CSSProperties | undefined {
  if (column.width === undefined) return undefined;
  const width = column.width + (index === 0 ? ROW_INSET_PX : 0);
  return { width: `${(width / TABLE_WIDTH_PX) * 100}%` };
}

/** First cell carries the row inset; the actions cell closes it on the right. */
const FIRST_CELL = 'pl-5';
const ACTIONS_CELL = 'w-[52px] pr-5';

/**
 * Entrance for a row: short fade and rise, staggered. Backwards fill keeps no
 * transform on the row afterwards, so menus inside it position against the
 * page. Reduced motion turns it off globally.
 */
function rowEnter(index: number): { className: string; style: CSSProperties } {
  return {
    className:
      'animate-in fade-in-0 slide-in-from-bottom-1 fill-mode-backwards animation-duration-300 ease-ui-out',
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

/** Desktop table header (46px, overline labels on the canvas tint). */
function TableHead({ columns }: { columns: ReadonlyArray<ColumnShape> }) {
  return (
    <thead className="border-y border-line bg-canvas">
      <tr>
        {columns.map((column, index) => (
          <th
            key={column.header}
            scope="col"
            style={columnStyle(column, index)}
            className={cn(
              'py-[14px] pr-3 text-left text-overline font-semibold text-fg-secondary uppercase',
              index === 0 && FIRST_CELL,
            )}
          >
            {column.header}
          </th>
        ))}
        <th scope="col" className={ACTIONS_CELL}>
          <span className="sr-only">Actions</span>
        </th>
      </tr>
    </thead>
  );
}

/**
 * The list inside a catalogue card: a table from 1024px, and stacked cards
 * (label and value per line) on tablets and phones. The first column is the
 * card title. With no rows, `empty` (an empty, no-results or error state)
 * shows under the table header.
 */
export function DataList<T>({
  label,
  columns,
  rows,
  rowKey,
  menu,
  dragRow,
  onRowClick,
  empty,
}: {
  label: string;
  columns: ReadonlyArray<Column<T>>;
  rows: ReadonlyArray<T>;
  rowKey: (row: T) => string;
  menu?: (row: T) => ReactNode;
  /** Makes rows draggable (desktop table only). */
  dragRow?: (row: T) => DragHandlers;
  /**
   * Makes the whole row (or card) open the item. Keep a real link or button in
   * the first cell for keyboards; clicks on links, buttons and menus inside the
   * row are left to them.
   */
  onRowClick?: (row: T) => void;
  empty?: ReactNode;
}) {
  const [title, ...rest] = columns;
  if (!title) return null;
  const cardColumns = rest.filter((column) => !column.hideInCard);
  const rowClick = (row: T) =>
    onRowClick
      ? (event: MouseEvent) => {
          const target = event.target as HTMLElement;
          if (target.closest('a, button, [role="menu"], [role="dialog"]')) return;
          onRowClick(row);
        }
      : undefined;

  if (rows.length === 0) {
    return (
      <>
        <table className="hidden w-full table-fixed border-collapse lg:table" aria-hidden>
          <TableHead columns={columns} />
        </table>
        {empty}
      </>
    );
  }

  return (
    <>
      <div className="hidden lg:block">
        <table className="w-full table-fixed border-collapse text-left" aria-label={label}>
          <TableHead columns={columns} />
          <tbody>
            {rows.map((row, index) => {
              const enter = rowEnter(index);
              const drag = dragRow?.(row);
              return (
                <tr
                  key={rowKey(row)}
                  {...drag}
                  onClick={rowClick(row)}
                  style={enter.style}
                  className={cn(
                    'border-b border-line transition-colors hover:bg-canvas',
                    onRowClick && 'cursor-pointer',
                    enter.className,
                  )}
                >
                  {columns.map((column, columnIndex) => (
                    <td
                      key={column.key}
                      className={cn(
                        'h-[60px] py-3 pr-3 align-middle text-body-sm text-fg',
                        columnIndex === 0 && FIRST_CELL,
                        column.className,
                      )}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                  <td className={cn(ACTIONS_CELL, 'text-right')}>
                    <div className="flex justify-end">{menu?.(row)}</div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul aria-label={label} className="flex flex-col gap-2.5 p-3 lg:hidden">
        {rows.map((row, index) => {
          const enter = rowEnter(index);
          return (
            <li
              key={rowKey(row)}
              onClick={rowClick(row)}
              style={enter.style}
              className={cn(
                'flex flex-col gap-2 rounded-lg border border-line p-[14px]',
                onRowClick && 'cursor-pointer transition-colors hover:bg-canvas',
                enter.className,
              )}
            >
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1 text-body-sm text-fg">
                  {(title.cardCell ?? title.cell)(row)}
                </div>
                {menu?.(row)}
              </div>
              {cardColumns.map((column) => (
                <div
                  key={column.key}
                  className={cn(
                    'flex min-h-[18px] items-center justify-between gap-4',
                    column.hideOnPhone && 'max-md:hidden',
                  )}
                >
                  <span className="shrink-0 text-caption text-fg-tertiary">
                    {column.cardHeader ?? column.header}
                  </span>
                  <span className="flex min-w-0 justify-end text-right text-body-sm text-fg">
                    {(column.cardCell ?? column.cell)(row)}
                  </span>
                </div>
              ))}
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
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate text-body-sm font-medium text-fg">{primary}</span>
      {secondary ? (
        <span className="truncate text-caption text-fg-secondary">{secondary}</span>
      ) : null}
    </div>
  );
}

/**
 * Placeholder while a list loads: the real table header with one bar per
 * cell on desktop; slim one-bar cards and a visible "Loading exams…" below.
 */
export function ListSkeleton({
  columns,
  label,
  rows = PAGE_SIZE,
}: {
  columns: ReadonlyArray<ColumnShape>;
  /** "Loading exams…" */
  label: string;
  rows?: number;
}) {
  return (
    <div role="status" aria-label={label}>
      <table className="hidden w-full table-fixed border-collapse lg:table" aria-hidden>
        <TableHead columns={columns} />
        <tbody>
          {Array.from({ length: rows }, (_, row) => (
            <tr key={row} className="border-b border-line">
              {columns.map((column, index) => (
                <td
                  key={column.header}
                  className={cn('h-[60px] pr-3 align-middle', index === 0 && FIRST_CELL)}
                >
                  <Skeleton
                    className={cn(
                      'h-3 rounded-full',
                      index === 0 ? 'w-[170px] max-w-full' : 'w-20',
                    )}
                  />
                </td>
              ))}
              <td className={ACTIONS_CELL} />
            </tr>
          ))}
        </tbody>
      </table>
      <div aria-hidden className="flex flex-col gap-2.5 p-3 lg:hidden">
        {Array.from({ length: PAGE_SIZE }, (_, row) => (
          <div key={row} className="rounded-lg border border-line p-[14px]">
            <Skeleton className="h-3 w-[170px] max-w-full rounded-full" />
          </div>
        ))}
      </div>
      <p className="flex min-h-11 items-center px-5 py-3 text-caption text-fg-secondary lg:sr-only">
        {label}
      </p>
    </div>
  );
}

const PAGE_BUTTON =
  'grid h-8 min-w-8 place-items-center rounded-md border px-1 border-line text-caption font-medium text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:pointer-events-none';

/** "Showing 1–8 of 46 exams" with page buttons; collapses long ranges with an ellipsis. */
export function Pagination({
  page,
  pageCount,
  onChange,
  summary,
  className,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
  summary: ReactNode;
  /** Padding overrides for lists laid out differently from the catalogue tables. */
  className?: string;
}) {
  const pages = pageNumbers(page, pageCount);
  return (
    <div
      className={cn(
        'flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3',
        className,
      )}
    >
      <p className="text-caption text-fg-secondary">{summary}</p>
      {pageCount > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => onChange(page - 1)}
            className={PAGE_BUTTON}
          >
            <ChevronLeft aria-hidden className="size-4" />
          </button>
          {pages.map((item, index) =>
            item === 'gap' ? (
              <span
                key={`gap-${index}`}
                aria-hidden
                className="grid size-8 place-items-center text-caption font-medium text-fg"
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
                  PAGE_BUTTON,
                  item === page && 'border-action bg-action text-on-brand hover:bg-action-hover',
                )}
              >
                {item.toLocaleString('en-GB')}
              </button>
            ),
          )}
          <button
            type="button"
            aria-label="Next page"
            disabled={page >= pageCount}
            onClick={() => onChange(page + 1)}
            className={PAGE_BUTTON}
          >
            <ChevronRight aria-hidden className="size-4" />
          </button>
        </nav>
      ) : null}
    </div>
  );
}

/** Page numbers to show: first, last, and the neighbours of the current page ("1 2 … 6"). */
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
