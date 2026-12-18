'use client';

import { CloudOff, Download, Eye, FileText, History } from 'lucide-react';
import { format } from 'date-fns';
import { useRouter } from 'next/navigation';

import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatClockAt } from '@/lib/clock';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import type { ImportRecord } from '../../api/imports';
import { LIST_INFO } from '../../lib/import-lists';
import { RowMenu } from '../shared/controls';
import { Pagination, usePage } from '../shared/data-list';

const AUDIT_LOG = '/audit-logs';
/** Column widths on the designed 1110px table, in order: file, list, result, by, status, menu. */
const COLUMNS = ['w-[31%]', 'w-[11.7%]', 'w-[27%]', 'w-[15.3%]', 'w-[11.5%]', 'w-[56px]'];

/** "12 added · 3 updated" (or "Nothing changed"). */
function resultLine(record: ImportRecord): string {
  const parts = [
    record.added > 0 ? `${record.added.toLocaleString('en-GB')} added` : null,
    record.updated > 0 ? `${record.updated.toLocaleString('en-GB')} updated` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'Nothing changed';
}

const skippedLine = (record: ImportRecord) =>
  record.skippedCount === 0
    ? null
    : `${record.skippedCount.toLocaleString('en-GB')} ${record.skippedCount === 1 ? 'row' : 'rows'} skipped`;

const when = (record: ImportRecord) => {
  const date = new Date(record.importedAt);
  return `${format(date, 'd MMM yyyy')}, ${formatClockAt(date)}`;
};

function StatusBadge({ record }: { record: ImportRecord }) {
  return record.skippedCount > 0 ? (
    <Badge tone="warning" showDot>
      Partly imported
    </Badge>
  ) : (
    <Badge tone="success" showDot>
      Imported
    </Badge>
  );
}

/** Recent imports: a table on desktop, a list on tablets and phones. */
export function RecentImports({
  imports,
  isPending,
  error,
  isRetrying,
  onRetry,
  onViewDetails,
  onDownloadSkipped,
}: {
  imports: ReadonlyArray<ImportRecord>;
  isPending: boolean;
  error: unknown;
  isRetrying: boolean;
  onRetry: () => void;
  onViewDetails: (record: ImportRecord) => void;
  onDownloadSkipped: (record: ImportRecord) => void;
}) {
  const router = useRouter();
  const paging = usePage(imports, 'imports');
  const menu = (record: ImportRecord) => (
    <RowMenu
      itemName={record.fileName}
      width={272}
      actions={[
        { key: 'view', label: 'View details', icon: Eye, onSelect: () => onViewDetails(record) },
        ...(record.skippedCount > 0
          ? [
              {
                key: 'skipped',
                label: `Download skipped rows (${record.skippedCount.toLocaleString('en-GB')})`,
                icon: Download,
                onSelect: () => onDownloadSkipped(record),
              },
            ]
          : []),
        {
          key: 'audit',
          label: 'Open audit log',
          icon: History,
          onSelect: () => router.push(AUDIT_LOG),
        },
      ]}
    />
  );

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex flex-col gap-0.5 px-4 pt-5 pb-4 sm:px-6">
        <h2 className="text-h3 font-semibold tracking-[-0.005em] text-fg">Recent imports</h2>
        <p className="text-body-sm text-fg-secondary">
          Every import is also in the audit log. Imports are kept here for 12 months.
        </p>
      </div>

      {isPending ? (
        <ImportsSkeleton />
      ) : error ? (
        <div className="flex justify-center px-6 pt-10 pb-12">
          <EmptyState
            icon={CloudOff}
            tone="danger"
            className="max-w-none"
            title="We couldn’t load recent imports"
            description={`Check your connection and try again. Importing and exporting still work.${
              isApiError(error) ? ` Reference: ${error.requestId}` : ''
            }`}
            actions={
              <Button
                variant="secondary"
                onClick={onRetry}
                isLoading={isRetrying}
                loadingLabel="Trying again…"
              >
                Try again
              </Button>
            }
          />
        </div>
      ) : imports.length === 0 ? (
        <div className="flex justify-center px-6 pt-10 pb-12">
          <EmptyState
            icon={History}
            tone="brand"
            className="max-w-none"
            title="No imports yet"
            description="When you import a CSV file, it shows here with what was added, updated or skipped."
          />
        </div>
      ) : (
        <>
          <table className="w-full table-fixed border-collapse text-left max-lg:hidden">
            <thead className="border-y border-line bg-canvas">
              <tr>
                {['File', 'List', 'Result', 'By', 'Status', ''].map((header, index) => (
                  <th
                    key={header || 'menu'}
                    scope="col"
                    className={cn(
                      'py-3 text-overline font-semibold text-fg-secondary uppercase',
                      COLUMNS[index],
                      index === 0 ? 'pl-6' : 'pr-3',
                      index === 5 && 'pr-6',
                    )}
                  >
                    {header || <span className="sr-only">Actions</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paging.rows.map((record) => (
                <tr key={record.id} className="border-b border-line">
                  <td className="py-3.5 pl-6">
                    <span className="flex items-center gap-2.5">
                      <FileText aria-hidden className="size-5 shrink-0 text-icon" />
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate text-body-sm font-medium text-fg">
                          {record.fileName}
                        </span>
                        <span className="text-caption text-fg-secondary">{when(record)}</span>
                      </span>
                    </span>
                  </td>
                  <td className="pr-3 text-body-sm text-fg">{LIST_INFO[record.list].label}</td>
                  <td className="pr-3">
                    <span className="flex flex-col gap-0.5">
                      <span className="text-body-sm text-fg">{resultLine(record)}</span>
                      {skippedLine(record) ? (
                        <span className="text-caption text-fg-secondary">
                          {skippedLine(record)}
                        </span>
                      ) : null}
                    </span>
                  </td>
                  <td className="truncate pr-3 text-body-sm text-fg">{record.by.name}</td>
                  <td className="pr-3">
                    <StatusBadge record={record} />
                  </td>
                  <td className="pr-6">
                    <div className="flex justify-end">{menu(record)}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="border-t border-line lg:hidden">
            {paging.rows.map((record) => (
              <li key={record.id} className="flex gap-3 border-b border-line px-4 py-4 sm:px-6">
                <FileText aria-hidden className="mt-0.5 size-5 shrink-0 text-icon" />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="truncate text-body-sm font-medium text-fg">{record.fileName}</p>
                  <p className="text-body-sm text-fg">
                    {[LIST_INFO[record.list].label, resultLine(record), skippedLine(record)]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <p className="text-caption text-fg-secondary">
                    {`${when(record)} · ${record.by.name}`}
                  </p>
                  <span className="mt-1 sm:hidden">
                    <StatusBadge record={record} />
                  </span>
                </div>
                <span className="self-center max-sm:hidden">
                  <StatusBadge record={record} />
                </span>
                <span className="max-sm:self-start sm:self-center">{menu(record)}</span>
              </li>
            ))}
          </ul>

          <Pagination
            page={paging.page}
            pageCount={paging.pageCount}
            onChange={paging.setPage}
            className="px-4 py-4 sm:px-6"
            summary={
              paging.pageCount === 1
                ? `Showing ${imports.length} of ${imports.length} ${imports.length === 1 ? 'import' : 'imports'}`
                : `Showing ${paging.from}–${paging.to} of ${imports.length} imports`
            }
          />
        </>
      )}
    </section>
  );
}

/** Four placeholder rows under the real table header (desktop) or as list rows. */
function ImportsSkeleton() {
  const widths = [
    ['w-[280px]', 'w-[100px]', 'w-[240px]', 'w-[140px]', 'w-[90px]'],
    ['w-[273px]', 'w-[93px]', 'w-[233px]', 'w-[133px]', 'w-[83px]'],
    ['w-[266px]', 'w-[86px]', 'w-[226px]', 'w-[126px]', 'w-[76px]'],
    ['w-[259px]', 'w-[79px]', 'w-[219px]', 'w-[119px]', 'w-[69px]'],
  ];
  return (
    <div role="status" aria-label="Loading recent imports">
      <div className="flex border-y border-line bg-canvas px-6 py-3 max-lg:hidden">
        {['File', 'List', 'Result', 'By', 'Status'].map((header, index) => (
          <span
            key={header}
            className={cn(
              'text-overline font-semibold text-fg-secondary uppercase',
              ['w-[31%]', 'w-[11.7%]', 'w-[27%]', 'w-[15.3%]', 'w-[11.5%]'][index],
            )}
          >
            {header}
          </span>
        ))}
      </div>
      {widths.map((row, index) => (
        <div
          key={index}
          className="flex items-center gap-6 border-b border-line px-4 py-[18px] last:border-b-0 max-lg:border-t sm:px-6"
        >
          {row.map((width, cell) => (
            <Skeleton
              key={cell}
              className={cn('h-3 shrink rounded-full', width, cell > 1 && 'max-lg:hidden')}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
