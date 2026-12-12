'use client';

import { Filter } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';
import {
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
  NO_SESSION_FILTERS,
  SESSIONS_PAGE_SIZE,
  SESSION_TABS,
  type AdminSession,
  type SessionFilters,
  type SessionTab,
} from '../../api/contract';
import { useSessionList } from '../../api/queries';
import {
  KIND_LABELS,
  TAB_LABELS,
  VISIBILITY_LABELS,
  formatCount,
  formatMinutes,
  formatSlot,
} from '../../lib/format';
import { LoadErrorState, SessionBadge, SettingsCard, sessionHref } from '../bookings-ui';
import { SessionFiltersDialog, countFilters } from './filters-dialog';

const SEARCH_DELAY_MS = 300;

const EMPTY_TEXT: Record<SessionTab, string> = {
  upcoming: 'No confirmed sessions coming up. They appear here once a partner accepts.',
  requests: 'No sessions waiting for an answer right now.',
  inProgress: 'No sessions are happening right now.',
  history: 'No past sessions yet. Completed, cancelled and missed sessions appear here.',
};

function others(session: AdminSession): string {
  const rest = session.participants.filter((p) => p.id !== session.organiser.id);
  if (rest.length === 0) return 'No one else yet';
  if (rest.length === 1) return `with ${rest[0]?.fullName}`;
  return `with ${rest.length} others`;
}

const COLUMNS: ReadonlyArray<Column<AdminSession>> = [
  {
    key: 'session',
    header: 'Session',
    width: 270,
    cell: (row) => (
      <TwoLine
        primary={
          <Link
            href={sessionHref(row.id)}
            className="underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {row.title}
          </Link>
        }
        secondary={`${row.subject} · ${row.exam.name}`}
      />
    ),
  },
  {
    key: 'people',
    header: 'People',
    width: 200,
    cell: (row) => <TwoLine primary={row.organiser.fullName} secondary={others(row)} />,
    cardCell: (row) => (
      <span className="truncate">
        {row.organiser.fullName} {others(row)}
      </span>
    ),
  },
  {
    key: 'when',
    header: 'When (UTC)',
    width: 200,
    cell: (row) => {
      const slot = formatSlot(row.startsAt, row.endsAt);
      return <TwoLine primary={slot.day} secondary={slot.time} />;
    },
    cardCell: (row) => {
      const slot = formatSlot(row.startsAt, row.endsAt);
      return `${slot.day}, ${slot.time}`;
    },
  },
  {
    key: 'type',
    header: 'Type',
    width: 120,
    cell: (row) => (
      <TwoLine primary={KIND_LABELS[row.kind]} secondary={VISIBILITY_LABELS[row.visibility]} />
    ),
    cardCell: (row) => `${KIND_LABELS[row.kind]} · ${VISIBILITY_LABELS[row.visibility]}`,
    hideOnPhone: true,
  },
  {
    key: 'length',
    header: 'Length',
    width: 130,
    cell: (row) => <span className="whitespace-nowrap">{formatMinutes(row.minutes)}</span>,
    cardCell: (row) => formatMinutes(row.minutes),
    hideOnPhone: true,
  },
  {
    key: 'status',
    header: 'Status',
    width: 180,
    cell: (row) => <SessionBadge session={row} />,
  },
];

/** Every study session by tab, searchable by candidate and filterable, newest activity first. */
export function SessionsList({ index }: { index: number }) {
  const router = useRouter();
  const [tab, setTab] = useState<SessionTab>('upcoming');
  const [filters, setFilters] = useState<SessionFilters>(NO_SESSION_FILTERS);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [isFiltering, setIsFiltering] = useState(false);
  const settledSearch = useDebouncedValue(search, SEARCH_DELAY_MS);
  const list = useSessionList({ tab, filters, search: settledSearch, page });
  const filterCount = countFilters(filters);
  const hasFilters = filterCount > 0 || settledSearch.trim() !== '';

  const changeTab = (next: SessionTab) => {
    setTab(next);
    // A status picked on one tab may not exist on the next.
    setFilters((current) => ({ ...current, status: null }));
    setPage(1);
  };

  const data = list.data;
  const pageCount = data ? Math.max(1, Math.ceil(data.total / SESSIONS_PAGE_SIZE)) : 1;
  const from = data && data.total > 0 ? (page - 1) * SESSIONS_PAGE_SIZE + 1 : 0;
  const to = data ? Math.min(page * SESSIONS_PAGE_SIZE, data.total) : 0;

  return (
    <SettingsCard
      index={index}
      title="Sessions"
      subtitle="Every study session between candidates. Open one to see its timeline and act on it."
    >
      <SegmentedTabs
        label="Sessions"
        tabs={SESSION_TABS.map((key) => ({
          key,
          label: TAB_LABELS[key].label,
          compactLabel: TAB_LABELS[key].short,
        }))}
        value={tab}
        onChange={changeTab}
      />
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <SearchField
          label="Search sessions"
          placeholder="Search by candidate name or email"
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          className="h-10 md:max-w-[340px] md:flex-1"
        />
        <Button variant="secondary" onClick={() => setIsFiltering(true)} className="md:ml-auto">
          <Filter aria-hidden className="size-4" />
          {filterCount > 0 ? `Filters · ${filterCount}` : 'Filters'}
        </Button>
        {filterCount > 0 ? (
          <Button
            variant="ghost"
            onClick={() => {
              setFilters(NO_SESSION_FILTERS);
              setPage(1);
            }}
          >
            Clear filters
          </Button>
        ) : null}
      </div>

      <div
        className="-mx-5 -mb-5 overflow-hidden rounded-b-xl border-t border-line transition-opacity data-[updating=true]:opacity-60 md:-mx-6 md:-mb-6"
        data-updating={list.isPlaceholderData}
        aria-busy={list.isPlaceholderData}
      >
        {list.isPending ? (
          <ListSkeleton columns={COLUMNS} rows={6} label="Loading sessions…" />
        ) : list.isError ? (
          <LoadErrorState
            title="We couldn’t load the sessions"
            error={list.error}
            onRetry={() => void list.refetch()}
            isRetrying={list.isFetching}
            placement="section"
          />
        ) : (
          <>
            <DataList
              label={`${TAB_LABELS[tab].label} sessions`}
              columns={COLUMNS}
              rows={list.data.items}
              rowKey={(row) => row.id}
              onRowClick={(row) => router.push(sessionHref(row.id))}
              empty={
                <p className="px-5 py-16 text-center text-body-sm text-fg-secondary">
                  {hasFilters ? 'No sessions match these filters.' : EMPTY_TEXT[tab]}
                </p>
              }
            />
            {list.data.total > 0 ? (
              <Pagination
                page={page}
                pageCount={pageCount}
                onChange={setPage}
                summary={`Showing ${formatCount(from)} to ${formatCount(to)} of ${formatCount(list.data.total)} sessions`}
                className="border-t border-line"
              />
            ) : null}
          </>
        )}
      </div>

      {isFiltering ? (
        <SessionFiltersDialog
          tab={tab}
          value={filters}
          onApply={(next) => {
            setFilters(next);
            setPage(1);
            setIsFiltering(false);
          }}
          onClose={() => setIsFiltering(false)}
        />
      ) : null}
    </SettingsCard>
  );
}
