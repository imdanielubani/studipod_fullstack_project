'use client';

import { Filter, Inbox, SearchX } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { ContentCard } from '@/components/shared/content-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';
import { Toolbar } from '@/features/examination-management/components/shared/catalogue-page';
import {
  SearchField,
  SegmentedTabs,
} from '@/features/examination-management/components/shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
} from '@/features/examination-management/components/shared/data-list';
import { ListError, ListState } from '@/features/user-management/components/list/list-states';
import { cn } from '@/lib/utils';

import {
  SUPPORT_LIMITS,
  type TicketFilter,
  type TicketListQuery,
  type TicketPage,
} from '../../api/contract';
import { useSupportAgents, useSupportSummary, useTicketList } from '../../api/queries';
import { STATUS_LABELS, formatCount, plural } from '../../lib/format';
import { useSupportPermissions } from '../../lib/permissions';
import { useNow } from '../../lib/use-now';
import { NoSupportAccess, SUPPORT_CRUMB, ticketHref } from '../support-ui';
import { ticketColumns } from './ticket-columns';
import {
  NO_TICKET_FILTERS,
  TicketFiltersDialog,
  countFilters,
  filterLabels,
  type TicketFilters,
} from './ticket-filters-dialog';

const SEARCH_DELAY_MS = 300;

/** "Showing 1–20 of 46 tickets" (or "Showing 3 of 3 tickets" on one page). */
export function ticketsFooter(page: number, pageSize: number, shown: number, total: number) {
  const from = (page - 1) * pageSize + 1;
  const to = from + shown - 1;
  const range =
    from === 1 && to === total ? formatCount(total) : `${formatCount(from)}–${formatCount(to)}`;
  return `Showing ${range} of ${plural(total, 'ticket')}`;
}

/** Sidebar › Support › Tickets: every ticket by status, searchable and filterable. */
export function TicketsPage() {
  const { canView } = useSupportPermissions();
  return canView ? (
    <TicketsList />
  ) : (
    <>
      <TicketsHeader />
      <PageContent className="pt-4 md:pt-0">
        <NoSupportAccess />
      </PageContent>
    </>
  );
}

function TicketsHeader({ canView = false }: { canView?: boolean }) {
  const summary = useSupportSummary(canView);
  const data = summary.data;
  const badge =
    data === undefined ? null : (
      <Badge tone={data.overdue > 0 ? 'danger' : 'success'} showDot className="max-md:hidden">
        {data.overdue > 0 ? `${formatCount(data.overdue)} overdue` : 'Nothing overdue'}
      </Badge>
    );
  return (
    <PageHeader
      title="Support tickets"
      description="Questions and problems candidates send from Help. Reply, assign and keep them moving."
      breadcrumb={[SUPPORT_CRUMB, { label: 'Tickets' }]}
      badge={badge}
      stats={
        data
          ? [
              { label: 'Open', value: formatCount(data.open) },
              { label: 'Unassigned', value: formatCount(data.unassigned) },
              { label: 'Assigned to me', value: formatCount(data.mine) },
            ]
          : undefined
      }
      showStatsOnPhone={false}
    />
  );
}

function TicketsList() {
  const router = useRouter();
  const now = useNow();
  const [status, setStatus] = useState<TicketFilter>('all');
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, SEARCH_DELAY_MS).trim();
  const [filters, setFilters] = useState<TicketFilters>(NO_TICKET_FILTERS);
  const [isFiltering, setIsFiltering] = useState(false);
  const [pageState, setPageState] = useState({ page: 1, key: '' });

  // Changing the tab, search or filters starts again on page 1.
  const listKey = `${status}|${search}|${JSON.stringify(filters)}`;
  const page = pageState.key === listKey ? pageState.page : 1;
  const query: TicketListQuery = { status, search, ...filters, page };
  const list = useTicketList(query);
  const agents = useSupportAgents();
  const agentItems = agents.data?.items ?? [];
  const labels = filterLabels(filters, agentItems);
  const filterCount = countFilters(filters);
  const counts = list.data?.counts;
  const columns = useMemo(() => ticketColumns(now), [now]);

  return (
    <>
      <TicketsHeader canView />
      <PageContent className="pt-4 md:pt-0">
        <ContentCard className="overflow-hidden shadow-elevation-sm">
          <Toolbar
            className="gap-3 lg:gap-4"
            tabs={
              <SegmentedTabs
                label="Ticket status"
                value={status}
                onChange={setStatus}
                tabs={[
                  { key: 'all', label: 'All', count: counts?.all },
                  { key: 'open', label: 'Open', count: counts?.open },
                  {
                    key: 'awaiting-candidate',
                    label: STATUS_LABELS['awaiting-candidate'],
                    compactLabel: 'Pending',
                    count: counts?.awaitingCandidate,
                  },
                  { key: 'resolved', label: 'Resolved', count: counts?.resolved },
                  { key: 'closed', label: 'Closed', count: counts?.closed },
                ]}
              />
            }
          >
            <SearchField
              value={searchInput}
              onChange={(next) => setSearchInput(next.slice(0, SUPPORT_LIMITS.search))}
              placeholder="TCK number, subject, name or email"
              label="Search tickets"
            />
            <Button variant="secondary" onClick={() => setIsFiltering(true)}>
              <Filter aria-hidden className="size-4" />
              {filterCount > 0 ? `Filters · ${filterCount}` : 'Filters'}
            </Button>
          </Toolbar>

          <div
            key={status}
            className="animate-in ease-ui-out animation-duration-200 slide-in-from-bottom-1"
          >
            <TicketsTable
              list={list}
              columns={columns}
              status={status}
              search={search}
              filterLabels={labels}
              onPage={(next) => setPageState({ page: next, key: listKey })}
              onOpen={(id) => router.push(ticketHref(id))}
              onClearSearch={() => setSearchInput('')}
              onClearFilters={() => setFilters(NO_TICKET_FILTERS)}
            />
          </div>
        </ContentCard>
      </PageContent>

      {isFiltering ? (
        <TicketFiltersDialog
          value={filters}
          agents={agentItems}
          onApply={(next) => {
            setFilters(next);
            setIsFiltering(false);
          }}
          onClose={() => setIsFiltering(false)}
        />
      ) : null}
    </>
  );
}

const EMPTY_TABS: Record<Exclude<TicketFilter, 'all'>, { title: string; description: string }> = {
  open: {
    title: 'No open tickets',
    description: 'Tickets waiting for support show here.',
  },
  'awaiting-candidate': {
    title: 'Nothing pending on candidates',
    description: 'Tickets show here after you reply, until the candidate answers.',
  },
  resolved: {
    title: 'No resolved tickets',
    description: 'Tickets you resolve show here. A candidate can reopen one for 7 days.',
  },
  closed: {
    title: 'No closed tickets',
    description: 'Tickets closed by the team or by the candidate show here.',
  },
};

function TicketsTable({
  list,
  columns,
  status,
  search,
  filterLabels: labels,
  onPage,
  onOpen,
  onClearSearch,
  onClearFilters,
}: {
  list: ReturnType<typeof useTicketList>;
  columns: ReturnType<typeof ticketColumns>;
  status: TicketFilter;
  search: string;
  filterLabels: ReadonlyArray<string>;
  onPage: (page: number) => void;
  onOpen: (id: string) => void;
  onClearSearch: () => void;
  onClearFilters: () => void;
}) {
  if (list.isPending) return <ListSkeleton columns={columns} label="Loading tickets…" />;
  const data: TicketPage | undefined = list.data;

  let empty: ReactNode;
  if (list.isError) {
    empty = (
      <ListError
        title="We couldn’t load tickets"
        error={list.error}
        onRetry={() => void list.refetch()}
        isRetrying={list.isFetching}
      />
    );
  } else if (search) {
    empty = (
      <ListState
        icon={SearchX}
        title={`No tickets match “${search}”`}
        description="Search by TCK number, subject, or the candidate’s full name or email."
        action={
          <Button variant="secondary" onClick={onClearSearch}>
            Clear search
          </Button>
        }
      />
    );
  } else if (labels.length > 0) {
    empty = (
      <ListState
        icon={SearchX}
        title="No tickets match these filters"
        description={`Filters on: ${labels.join(', ')}.`}
        action={
          <Button variant="secondary" onClick={onClearFilters}>
            Clear filters
          </Button>
        }
      />
    );
  } else if (status !== 'all') {
    empty = <ListState icon={SearchX} {...EMPTY_TABS[status]} />;
  } else {
    empty = (
      <ListState
        icon={Inbox}
        tone="brand"
        title="No tickets yet"
        description="Tickets show here as soon as a candidate contacts support."
      />
    );
  }

  const rows = list.isError || !data ? [] : data.items;
  const isStale = list.isPlaceholderData;
  return (
    <div aria-busy={isStale || undefined} className={cn(isStale && 'pointer-events-none')}>
      <DataList
        label="Support tickets"
        columns={columns}
        rows={rows}
        rowKey={(ticket) => ticket.id}
        onRowClick={(ticket) => onOpen(ticket.id)}
        empty={empty}
      />
      {data && rows.length > 0 ? (
        <Pagination
          page={data.page}
          pageCount={Math.max(1, Math.ceil(data.total / data.pageSize))}
          onChange={onPage}
          summary={[
            ticketsFooter(data.page, data.pageSize, rows.length, data.total),
            ...(labels.length > 0 ? [labels.join(', ')] : []),
          ].join(' · ')}
          className="max-md:flex-col max-md:items-start"
        />
      ) : null}
    </div>
  );
}
