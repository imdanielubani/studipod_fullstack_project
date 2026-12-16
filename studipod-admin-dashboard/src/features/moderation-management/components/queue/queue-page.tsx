'use client';

import { Check, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Toolbar } from '@/features/examination-management/components/shared/catalogue-page';
import {
  FilterMenu,
  SearchField,
  SegmentedTabs,
} from '@/features/examination-management/components/shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';
import {
  ListEmpty,
  LoadError,
  NoResults,
} from '@/features/examination-management/components/shared/states';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';

import { QUEUE_PAGE_SIZE, type CaseRow, type HandledBy, type QueueTab } from '../../api/contract';
import { useAssignees, useCaseList, useModerationSummary } from '../../api/queries';
import {
  REPEATED_BLOCKS_LABEL,
  REPEATED_BLOCKS_TEXT,
  WHERE_LABELS,
  caseReasonLine,
  formatCount,
  formatWhen,
  handlerLabel,
  plural,
} from '../../lib/format';
import { useModerationPermissions } from '../../lib/permissions';
import { ModerationListPage, RowChevron } from '../moderation-page';
import { CaseStatusBadge, SeverityBadge, caseHref } from '../moderation-ui';

const SEARCH_DELAY_MS = 300;

const COLUMNS: ReadonlyArray<Column<CaseRow>> = [
  {
    key: 'report',
    header: 'Report',
    width: 156,
    cell: (row) => (
      <Link
        href={caseHref(row.id)}
        className="block min-w-0 rounded-sm focus-visible:shadow-focus focus-visible:outline-none"
      >
        <TwoLine primary={row.number} secondary={caseReasonLine(row)} />
      </Link>
    ),
    cardCell: (row) => (
      <Link href={caseHref(row.id)} className="block min-w-0 focus-visible:outline-none">
        <TwoLine primary={`${row.number} · ${caseReasonLine(row)}`} />
      </Link>
    ),
  },
  {
    key: 'about',
    header: 'About',
    width: 230,
    cell: (row) => <TwoLine primary={row.subject.fullName} secondary={WHERE_LABELS[row.where]} />,
    cardCell: (row) => `${row.subject.fullName} · ${WHERE_LABELS[row.where]}`,
  },
  {
    key: 'severity',
    header: 'Severity',
    width: 170,
    cell: (row) => (
      <span className="flex flex-wrap items-center gap-1.5">
        <SeverityBadge severity={row.severity} />
        {row.repeatedBlocks ? <RepeatedBlocksFlag /> : null}
      </span>
    ),
  },
  {
    key: 'handler',
    header: 'Handled by',
    width: 150,
    cell: (row) => <span className="truncate">{handlerLabel(row)}</span>,
    hideOnPhone: true,
  },
  {
    key: 'due',
    header: 'Due',
    width: 150,
    cell: (row) =>
      row.isOverdue ? (
        <span className="font-medium text-danger-fg">Overdue</span>
      ) : row.status === 'decided' ? (
        <span className="text-fg-secondary">Ready to close</span>
      ) : (
        formatWhen(row.dueAt)
      ),
  },
  { key: 'status', header: 'Status', cell: (row) => <CaseStatusBadge status={row.status} /> },
];

/** A case raised because several different people blocked the person. */
function RepeatedBlocksFlag() {
  return (
    <span title={REPEATED_BLOCKS_TEXT}>
      <Badge tone="danger">{REPEATED_BLOCKS_LABEL}</Badge>
    </span>
  );
}

/** Moderation › Queue: open reports and blocks, most serious first. */
export function QueuePage() {
  const router = useRouter();
  const { adminId, canView } = useModerationPermissions();
  const [tab, setTab] = useState<QueueTab>('all');
  const [handledBy, setHandledBy] = useState<HandledBy>('anyone');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const term = useDebouncedValue(search.trim(), SEARCH_DELAY_MS);
  const summary = useModerationSummary({ enabled: canView });
  const assignees = useAssignees({ enabled: canView });
  const list = useCaseList({ tab, handledBy, status: 'open', search: term, page });
  const data = list.data;
  const pageCount = data ? Math.max(1, Math.ceil(data.total / QUEUE_PAGE_SIZE)) : 1;
  const isFiltered = term !== '' || handledBy !== 'anyone';

  const reset = () => setPage(1);
  const handlerOptions = [
    { value: 'anyone', label: 'Anyone' },
    { value: 'me', label: 'Me' },
    { value: 'none', label: 'No one yet' },
    ...(assignees.data ?? [])
      .filter((admin) => admin.id !== adminId && admin.fullName)
      .map((admin) => ({ value: admin.id, label: admin.fullName })),
  ].map((option) => ({
    ...option,
    leading: (
      <Check
        aria-hidden
        className={
          option.value === handledBy
            ? 'size-4 shrink-0 text-icon-brand'
            : 'size-4 shrink-0 opacity-0'
        }
      />
    ),
  }));

  const overdue = summary.data?.overdue ?? 0;
  const badge = summary.isSuccess ? (
    overdue > 0 ? (
      <Badge tone="danger" showDot>
        {formatCount(overdue)} overdue
      </Badge>
    ) : summary.data.open === 0 ? (
      <Badge tone="success" showDot>
        All clear
      </Badge>
    ) : null
  ) : null;

  const shown = data?.items.length ?? 0;
  const footer = (() => {
    if (!data) return '';
    const what = plural(data.total, 'open report');
    const range =
      data.total > QUEUE_PAGE_SIZE
        ? `Showing ${(page - 1) * QUEUE_PAGE_SIZE + 1}–${(page - 1) * QUEUE_PAGE_SIZE + shown} of ${what}`
        : `Showing ${formatCount(shown)} of ${what}`;
    if (handledBy === 'me') return `${range} assigned to you`;
    return `${range} · most serious first`;
  })();

  return (
    <ModerationListPage
      title="Moderation queue"
      crumb="Moderation queue"
      badge={badge}
      description="Reports and blocks from candidates, most serious first. Every decision is recorded with a reason."
      phoneDescription="Reports and blocks from candidates, most serious first."
      stats={
        summary.isSuccess
          ? [
              { label: 'Open', value: formatCount(summary.data.open) },
              { label: 'Assigned to you', value: formatCount(summary.data.assignedToMe) },
              { label: 'Not assigned', value: formatCount(summary.data.notAssigned) },
            ]
          : undefined
      }
      toolbar={
        <Toolbar
          tabs={
            <SegmentedTabs
              label="Report type"
              value={tab}
              onChange={(next) => {
                setTab(next);
                reset();
              }}
              tabs={[
                { key: 'all', label: 'All', count: data?.counts.all },
                { key: 'users', label: 'Users', count: data?.counts.users },
                { key: 'messages', label: 'Messages', count: data?.counts.messages },
              ]}
            />
          }
        >
          <SearchField
            value={search}
            onChange={(value) => {
              setSearch(value);
              reset();
            }}
            placeholder="Report ID or user"
            label="Search reports"
          />
          <FilterMenu
            label="Handled by"
            value={handledBy}
            onChange={(value) => {
              setHandledBy(value);
              reset();
            }}
            width={200}
            options={handlerOptions}
          />
        </Toolbar>
      }
    >
      {list.isPending ? (
        <ListSkeleton columns={COLUMNS} label="Loading reports…" rows={6} />
      ) : (
        <div
          className="transition-opacity data-[updating=true]:opacity-60"
          data-updating={list.isPlaceholderData}
        >
          <DataList
            label="Open reports"
            columns={COLUMNS}
            rows={list.isError ? [] : (data?.items ?? [])}
            rowKey={(row) => row.id}
            onRowClick={(row) => router.push(caseHref(row.id))}
            menu={() => <RowChevron />}
            empty={
              list.isError ? (
                <LoadError
                  title="We couldn’t load the queue"
                  error={list.error}
                  onRetry={() => void list.refetch()}
                  isRetrying={list.isFetching}
                />
              ) : isFiltered ? (
                <NoResults
                  title={
                    term ? `No open reports match “${term}”` : 'No open reports for this person'
                  }
                  description={
                    term
                      ? 'Check the report ID or the name, or clear the search.'
                      : 'Choose Anyone to see every open report.'
                  }
                  clearLabel={term ? 'Clear search' : 'Show everyone’s'}
                  onClear={() => {
                    setSearch('');
                    setHandledBy('anyone');
                    reset();
                  }}
                />
              ) : (
                <ListEmpty
                  icon={ShieldCheck}
                  title="No open reports"
                  description="New reports show here as soon as they come in."
                />
              )
            }
          />
        </div>
      )}
      {data && shown > 0 ? (
        <Pagination page={page} pageCount={pageCount} onChange={setPage} summary={footer} />
      ) : null}
    </ModerationListPage>
  );
}
