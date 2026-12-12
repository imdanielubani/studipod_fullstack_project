'use client';

import { ArrowRight, Download, Lock } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';
import {
  FilterMenu,
  SearchField,
} from '@/features/examination-management/components/shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
  type Column,
} from '@/features/examination-management/components/shared/data-list';
import { downloadCsv } from '@/features/examination-management/lib/csv';

import {
  REQUESTS_PAGE_SIZE,
  REQUEST_STATUSES,
  type RequestLogRow,
  type RequestStatus,
} from '../../api/contract';
import { useExportRequests, useRequestLog } from '../../api/queries';
import { STATUS_LABELS, STATUS_TONES, formatCount, formatDateTime } from '../../lib/rules';
import { LoadErrorState, SettingsCard } from '../matching-ui';

const SEARCH_DELAY_MS = 300;
const ALL = 'all';

const userHref = (id: string) => `/users/${encodeURIComponent(id)}` as Route;

function PersonLink({ id, name }: { id: string; name: string }) {
  return (
    <Link
      href={userHref(id)}
      className="truncate font-medium text-fg underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
    >
      {name}
    </Link>
  );
}

const COLUMNS: ReadonlyArray<Column<RequestLogRow>> = [
  {
    key: 'people',
    header: 'From and to',
    width: 330,
    cell: (row) => (
      <span className="flex min-w-0 items-center gap-1.5 text-body-sm">
        <PersonLink {...row.sender} />
        <ArrowRight aria-label="to" className="size-3.5 shrink-0 text-icon" />
        <PersonLink {...row.recipient} />
      </span>
    ),
  },
  { key: 'exam', header: 'Exam', width: 170, cell: (row) => row.examName },
  {
    key: 'match',
    header: 'Match',
    width: 90,
    cell: (row) => <span className="tabular-nums">{row.matchPercent}%</span>,
  },
  {
    key: 'status',
    header: 'Status',
    width: 130,
    cell: (row) => (
      <Badge tone={STATUS_TONES[row.status]} showDot>
        {STATUS_LABELS[row.status]}
      </Badge>
    ),
  },
  { key: 'sent', header: 'Sent', width: 170, cell: (row) => formatDateTime(row.createdAt) },
  {
    key: 'answered',
    header: 'Answered',
    hideOnPhone: true,
    cell: (row) => {
      if (row.respondedAt) return formatDateTime(row.respondedAt);
      return row.status === 'expired' ? 'No reply' : 'Not yet';
    },
  },
];

/** The requests log: every connection request, filterable, with a CSV export. Notes stay private. */
export function RequestsLog({
  exams,
  index,
}: {
  exams: ReadonlyArray<{ examId: string; name: string }>;
  index: number;
}) {
  const [status, setStatus] = useState<RequestStatus | null>(null);
  const [examId, setExamId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const settledSearch = useDebouncedValue(search, SEARCH_DELAY_MS);
  const filters = { status, examId, search: settledSearch };
  const log = useRequestLog({ ...filters, page });
  const exporter = useExportRequests();
  const hasFilters = status !== null || examId !== null || settledSearch.trim() !== '';

  const changeFilters = (apply: () => void) => {
    apply();
    setPage(1);
  };

  const handleExport = () => {
    exporter.mutate(filters, {
      onSuccess: (csv) => {
        downloadCsv(`matching-requests-${new Date().toISOString().slice(0, 10)}.csv`, csv);
        notify.success({ title: 'Requests exported', description: 'The CSV file is downloading.' });
      },
      onError: () => notify.error({ title: 'We couldn’t export the requests. Try again.' }),
    });
  };

  const data = log.data;
  const pageCount = data ? Math.max(1, Math.ceil(data.total / REQUESTS_PAGE_SIZE)) : 1;
  const from = data && data.total > 0 ? (page - 1) * REQUESTS_PAGE_SIZE + 1 : 0;
  const to = data ? Math.min(page * REQUESTS_PAGE_SIZE, data.total) : 0;

  return (
    <SettingsCard
      index={index}
      title="Requests log"
      subtitle={
        <span className="inline-flex items-center gap-1.5">
          <Lock aria-hidden className="size-3.5 shrink-0" />
          Notes sent with requests are private and never shown here.
        </span>
      }
      action={
        <Button
          variant="secondary"
          onClick={handleExport}
          isLoading={exporter.isPending}
          loadingLabel="Exporting…"
          disabled={!data || data.total === 0}
        >
          <Download aria-hidden className="size-4" />
          Export CSV
        </Button>
      }
    >
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <SearchField
          label="Search requests"
          placeholder="Search by name"
          value={search}
          onChange={(value) => changeFilters(() => setSearch(value))}
          className="h-10 md:max-w-[280px] md:flex-1"
        />
        <div className="flex gap-2">
          <FilterMenu
            label="All statuses"
            phoneLabel="Status"
            value={status ?? ALL}
            onChange={(value) =>
              changeFilters(() => setStatus(value === ALL ? null : (value as RequestStatus)))
            }
            options={[
              { value: ALL, label: 'All statuses' },
              ...REQUEST_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] })),
            ]}
            className="max-md:flex-1"
          />
          <FilterMenu
            label="All exams"
            phoneLabel="Exam"
            value={examId ?? ALL}
            onChange={(value) => changeFilters(() => setExamId(value === ALL ? null : value))}
            options={[
              { value: ALL, label: 'All exams' },
              ...exams.map((exam) => ({ value: exam.examId, label: exam.name })),
            ]}
            className="max-md:flex-1"
          />
        </div>
      </div>

      <div className="-mx-5 -mb-5 overflow-hidden rounded-b-xl border-t border-line md:-mx-6 md:-mb-6">
        {log.isPending ? (
          <ListSkeleton columns={COLUMNS} rows={5} label="Loading requests…" />
        ) : log.isError ? (
          <div className="p-5">
            <LoadErrorState
              title="We couldn’t load the requests"
              error={log.error}
              onRetry={() => void log.refetch()}
              isRetrying={log.isFetching}
            />
          </div>
        ) : (
          <>
            <DataList
              label="Connection requests"
              columns={COLUMNS}
              rows={log.data.items}
              rowKey={(row) => row.id}
              empty={
                <p className="px-5 py-12 text-center text-body-sm text-fg-secondary">
                  {hasFilters
                    ? 'No requests match these filters.'
                    : 'No connection requests yet. They appear here once candidates start connecting.'}
                </p>
              }
            />
            {log.data.total > 0 ? (
              <Pagination
                page={page}
                pageCount={pageCount}
                onChange={setPage}
                summary={`Showing ${formatCount(from)} to ${formatCount(to)} of ${formatCount(log.data.total)} requests`}
                className="border-t border-line"
              />
            ) : null}
          </>
        )}
      </div>
    </SettingsCard>
  );
}
