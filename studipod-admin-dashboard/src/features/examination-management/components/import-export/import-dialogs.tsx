'use client';

import { CircleAlert, FileText, LoaderCircle } from 'lucide-react';
import { format } from 'date-fns';
import { useState } from 'react';

import { Button, TextButton } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatClockAt } from '@/lib/clock';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import { useSkippedRows } from '../../api/import-queries';
import type { ImportRecord } from '../../api/imports';
import {
  LIST_INFO,
  importableRows,
  type CheckedRow,
  type ImportCheck,
  type ImportListKey,
  type RowOutcome,
} from '../../lib/import-lists';
import { PAGE_SIZE, Pagination, rowEnter, usePage } from '../shared/data-list';
import { DialogFrame } from '../shared/dialogs';

const en = (value: number) => value.toLocaleString('en-GB');

/** "12 / new exams" boxes above the rows. Zero shows in the neutral grey. */
function Stat({
  value,
  label,
  tone,
}: {
  value: number;
  label: string;
  tone: 'success' | 'brand' | 'danger';
}) {
  const tones = {
    success: 'bg-success-bg text-success-fg',
    brand: 'bg-brand-soft text-link',
    danger: 'bg-danger-bg text-danger-fg',
  } as const;
  return (
    <div
      className={cn(
        'flex flex-col gap-1 rounded-lg px-3 py-3 sm:px-4',
        value === 0 ? 'bg-subtle text-fg' : tones[tone],
      )}
    >
      <span className="text-h2 font-semibold tabular-nums">{value.toLocaleString('en-GB')}</span>
      <span className="text-body-sm text-fg-secondary">{label}</span>
    </div>
  );
}

function Stats({
  list,
  added,
  updated,
  skipped,
  verb,
}: {
  list: ImportListKey;
  added: number;
  updated: number;
  skipped: number;
  /** Before importing: "new exams"; afterwards: "exams added". */
  verb: 'check' | 'done';
}) {
  const { many } = LIST_INFO[list];
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      <Stat
        value={added}
        label={verb === 'check' ? `new ${many}` : `${many} added`}
        tone="success"
      />
      <Stat value={updated} label={`${many} updated`} tone="brand" />
      <Stat value={skipped} label="rows skipped" tone="danger" />
    </div>
  );
}

const OUTCOME_LABEL: Record<RowOutcome, { label: string; className: string }> = {
  new: { label: 'New', className: 'text-success-fg' },
  update: { label: 'Update', className: 'text-link' },
  unchanged: { label: 'No change', className: 'text-fg-secondary' },
  skipped: { label: 'Skipped', className: 'text-danger-fg' },
};

type PreviewRow = Pick<CheckedRow, 'row' | 'display' | 'note'> & { outcome: RowOutcome };

function Result({ row }: { row: PreviewRow }) {
  const { label, className } = OUTCOME_LABEL[row.outcome];
  return (
    <span className="flex flex-col gap-0.5">
      <span className={cn('text-body-sm font-medium', className)}>{label}</span>
      {row.note && row.outcome !== 'new' ? (
        <span className="text-caption text-fg-secondary">{row.note}</span>
      ) : null}
    </span>
  );
}

/**
 * The checked rows: a table from 640px; on phones a list with the item on the
 * left and the result on the right.
 */
function RowsTable({ list, rows }: { list: ImportListKey; rows: ReadonlyArray<PreviewRow> }) {
  const { headers } = LIST_INFO[list];
  const itemClass = (row: PreviewRow) =>
    row.display.item === '(empty)' ? 'text-fg-tertiary' : 'font-medium text-fg';
  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <table className="w-full border-collapse text-left max-sm:hidden">
        <thead className="border-b border-line bg-canvas">
          <tr>
            {['Row', headers.item, headers.detail, headers.flag, 'Result'].map((header, index) => (
              <th
                key={header}
                scope="col"
                className={cn(
                  'py-3 text-overline font-semibold text-fg-secondary uppercase',
                  index === 0 ? 'w-[72px] pl-4' : 'pr-3',
                  index === 1 && 'w-[34%]',
                  (index === 2 || index === 3) && 'w-[90px]',
                )}
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={row.row}
              className={cn('border-b border-line last:border-b-0', rowEnter(index).className)}
              style={rowEnter(index).style}
            >
              <td className="py-3 pl-4 text-body-sm text-fg-secondary tabular-nums">{row.row}</td>
              <td className={cn('py-3 pr-3 text-body-sm', itemClass(row))}>{row.display.item}</td>
              <td className="py-3 pr-3 text-body-sm text-fg">{row.display.detail}</td>
              <td className="py-3 pr-3 text-body-sm text-fg">{row.display.flag}</td>
              <td className="py-3 pr-4">
                <Result row={row} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="sm:hidden">
        {rows.map((row, index) => (
          <li
            key={row.row}
            className={cn(
              'flex items-start justify-between gap-3 border-b border-line px-3 py-2.5 last:border-b-0',
              rowEnter(index).className,
            )}
            style={rowEnter(index).style}
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className={cn('truncate text-body-sm', itemClass(row))}>
                {row.display.item}
              </span>
              <span className="text-caption text-fg-secondary">
                {`${row.display.detail ? `${row.display.detail} · ` : ''}Row ${row.row}`}
              </span>
            </span>
            <span className="text-right">
              <Result row={row} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Rows a page at a time, so a file of 50,000 rows stays quick to show. `resetKey` starts
 * again at page 1 when the rows change.
 */
function PagedRows({
  list,
  rows,
  resetKey,
  noun = 'row',
}: {
  list: ImportListKey;
  rows: ReadonlyArray<PreviewRow>;
  resetKey: string;
  /** "row", or "skipped row" for past imports. */
  noun?: string;
}) {
  const paging = usePage(rows, resetKey);
  const total = `${en(rows.length)} ${rows.length === 1 ? noun : `${noun}s`}`;
  return (
    <div className="flex flex-col gap-2">
      <RowsTable list={list} rows={paging.rows} />
      <Pagination
        page={paging.page}
        pageCount={paging.pageCount}
        onChange={paging.setPage}
        className="px-0 py-0"
        summary={
          paging.pageCount === 1
            ? `Showing ${total}`
            : `Showing ${en(paging.from)}–${en(paging.to)} of ${total}`
        }
      />
    </div>
  );
}

/** "Most rows have the same problem." when one reason covers more than half of them. */
function sharedProblem(rows: ReadonlyArray<CheckedRow>): boolean {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.note ?? '', (counts.get(row.note ?? '') ?? 0) + 1);
  return Math.max(0, ...counts.values()) > rows.length / 2;
}

/**
 * "Check before importing": what each row will do. With nothing importable it
 * becomes "Nothing can be imported" and offers the skipped rows instead.
 */
export function CheckImportDialog({
  check,
  onClose,
  onImport,
  onDownloadSkipped,
  onChooseAnother,
}: {
  check: ImportCheck;
  onClose: () => void;
  onImport: () => void;
  onDownloadSkipped: () => void;
  onChooseAnother: () => void;
}) {
  const importable = importableRows(check).length;
  const total = check.rows.length;
  const { label } = LIST_INFO[check.list];
  const rowsText = `${en(total)} ${total === 1 ? 'row' : 'rows'}`;

  if (importable === 0) {
    const skipped = check.rows.filter((row) => row.outcome === 'skipped');
    const nothingSkipped = skipped.length === 0;
    return (
      <DialogFrame
        open
        onClose={onClose}
        icon={CircleAlert}
        tone="danger"
        size="lg"
        title="Nothing can be imported"
        description={
          nothingSkipped
            ? `${check.fileName} · ${label} · ${rowsText}. Every row is already in the list, so nothing was changed.`
            : `${check.fileName} · ${label} · ${rowsText}. Every row has a problem, so nothing was changed.`
        }
        footerClassName="max-sm:[&>*]:flex-1"
        footer={
          <>
            {nothingSkipped ? null : (
              <Button variant="secondary" onClick={onDownloadSkipped}>
                Download skipped rows
              </Button>
            )}
            <Button onClick={onChooseAnother}>Choose another file</Button>
          </>
        }
      >
        <Stats list={check.list} added={0} updated={0} skipped={check.skipped} verb="check" />
        <PagedRows
          list={check.list}
          rows={nothingSkipped ? check.rows : skipped}
          resetKey={check.fileName}
        />
        <p className="text-caption text-fg-secondary">
          {nothingSkipped
            ? 'Change the rows in the file and choose it again.'
            : sharedProblem(skipped)
              ? 'Most rows have the same problem. Fix them in the file and choose it again.'
              : 'Fix them in the file and choose it again.'}
        </p>
      </DialogFrame>
    );
  }

  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={FileText}
      size="lg"
      title="Check before importing"
      description={`${check.fileName} · ${label} · ${rowsText}. Nothing changes until you press Import.`}
      footerClassName="max-sm:[&>*]:flex-1"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onImport}>
            {`Import ${en(importable)} ${importable === 1 ? 'row' : 'rows'}`}
          </Button>
        </>
      }
    >
      <Stats
        list={check.list}
        added={check.added}
        updated={check.updated}
        skipped={check.skipped}
        verb="check"
      />
      <PagedRows list={check.list} rows={check.rows} resetKey={check.fileName} />
      {check.unchanged > 0 || check.skipped > 0 ? (
        <p className="text-caption text-fg-secondary">
          {check.unchanged > 0
            ? `${en(check.unchanged)} ${check.unchanged === 1 ? 'row is' : 'rows are'} already in the list. `
            : null}
          {check.skipped > 0 ? (
            <>
              {'Skipped rows aren’t imported. '}
              <TextButton
                onClick={onDownloadSkipped}
                className="text-caption font-normal underline max-sm:hidden"
              >
                Download skipped rows
              </TextButton>
            </>
          ) : null}
        </p>
      ) : null}
    </DialogFrame>
  );
}

/** Rows above which the server can take longer than a few seconds. */
const LARGE_IMPORT_ROWS = 5_000;

/** Shown while the rows are imported; it can't be closed. */
export function ImportingDialog({ total, done }: { total: number; done: number }) {
  const rows = `${en(total)} ${total === 1 ? 'row' : 'rows'}`;
  return (
    <DialogFrame
      open
      icon={LoaderCircle}
      iconClassName="animate-spin"
      isAlert
      title={`Importing ${rows}…`}
      description={
        total > LARGE_IMPORT_ROWS
          ? 'Keep this page open. A file this size can take a minute.'
          : 'Keep this page open. It only takes a few seconds.'
      }
    >
      <div className="flex flex-col gap-3">
        <div
          role="progressbar"
          aria-label="Import progress"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          className="h-2 overflow-hidden rounded-full bg-subtle"
        >
          <div
            className="h-full rounded-full bg-action transition-[width] duration-300 ease-ui-out"
            style={{ width: `${total === 0 ? 0 : (done / total) * 100}%` }}
          />
        </div>
        <p className="text-caption text-fg-secondary">{`${en(done)} of ${en(total)} done`}</p>
      </div>
    </DialogFrame>
  );
}

/** "Imported into Exams by Daniel Ubani on 2 Dec 2026 at 10:14 AM." */
function importedLine(record: ImportRecord): string {
  const date = new Date(record.importedAt);
  return `Imported into ${LIST_INFO[record.list].label} by ${record.by.name} on ${format(date, 'd MMM yyyy')} at ${formatClockAt(date)}.`;
}

/** A past import's skipped rows, read from the server a page at a time. */
function SkippedRows({ record }: { record: ImportRecord }) {
  const [page, setPage] = useState(1);
  const query = useSkippedRows(record.id, page, PAGE_SIZE);
  if (query.isPending) return <SkippedRowsLoading />;
  if (query.isError && !query.data) {
    return (
      <SkippedRowsError
        error={query.error}
        isRetrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  }
  const { items, total } = query.data;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = (query.data.page - 1) * PAGE_SIZE + 1;
  const to = Math.min(from + items.length - 1, total);
  const noun = `${en(total)} skipped ${total === 1 ? 'row' : 'rows'}`;
  return (
    <div className="flex flex-col gap-2" aria-busy={query.isPlaceholderData}>
      <RowsTable
        list={record.list}
        rows={items.map((row) => ({ ...row, outcome: 'skipped' as const }))}
      />
      <Pagination
        page={page}
        pageCount={pageCount}
        onChange={setPage}
        className="px-0 py-0"
        summary={pageCount === 1 ? `Showing ${noun}` : `Showing ${en(from)}–${en(to)} of ${noun}`}
      />
    </div>
  );
}

/** Placeholder lines while the first page of skipped rows loads. */
function SkippedRowsLoading() {
  return (
    <div
      role="status"
      aria-label="Loading skipped rows"
      className="flex flex-col gap-4 rounded-lg border border-line px-4 py-4"
    >
      {['w-[70%]', 'w-[55%]', 'w-[62%]', 'w-[48%]'].map((width) => (
        <Skeleton key={width} className={cn('h-3 rounded-full', width)} />
      ))}
    </div>
  );
}

function SkippedRowsError({
  error,
  isRetrying,
  onRetry,
}: {
  error: unknown;
  isRetrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-start gap-3 rounded-lg border border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between',
        rowEnter(0).className,
      )}
    >
      <span className="flex items-start gap-2.5">
        <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-danger-fg" />
        <span className="flex flex-col gap-0.5">
          <span className="text-body-sm font-medium text-fg">
            We couldn’t load the skipped rows
          </span>
          <span className="text-caption text-fg-secondary">
            {`Check your connection and try again.${isApiError(error) ? ` Reference: ${error.requestId}` : ''}`}
          </span>
        </span>
      </span>
      <Button
        variant="secondary"
        onClick={onRetry}
        isLoading={isRetrying}
        loadingLabel="Trying again…"
        className="max-sm:w-full"
      >
        Try again
      </Button>
    </div>
  );
}

/** One past import: totals and the rows that were skipped. */
export function ImportDetailsDialog({
  record,
  onClose,
  onDownloadSkipped,
  isDownloading = false,
}: {
  record: ImportRecord;
  onClose: () => void;
  onDownloadSkipped: () => void;
  isDownloading?: boolean;
}) {
  const skipped = record.skippedCount;
  const { many } = LIST_INFO[record.list];
  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={FileText}
      size="lg"
      title={record.fileName}
      description={importedLine(record)}
      footerClassName="max-sm:[&>*]:flex-1"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {skipped > 0 ? (
            <Button
              onClick={onDownloadSkipped}
              isLoading={isDownloading}
              loadingLabel="Downloading…"
            >
              Download skipped rows
            </Button>
          ) : null}
        </>
      }
    >
      <Stats
        list={record.list}
        added={record.added}
        updated={record.updated}
        skipped={skipped}
        verb="done"
      />
      {skipped > 0 ? (
        <>
          <SkippedRows key={record.id} record={record} />
          <p className="text-caption text-fg-secondary">
            {`${skipped === 1 ? 'This row was' : `These ${en(skipped)} rows were`} skipped. Fix ${skipped === 1 ? 'it' : 'them'} in the file and import it again; existing ${many} are updated, not duplicated.`}
          </p>
        </>
      ) : (
        <p className="text-caption text-fg-secondary">Every row in the file was imported.</p>
      )}
    </DialogFrame>
  );
}
