'use client';

import { FolderPlus, Lock, RefreshCw, SearchX, Trash2, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { ContentCard } from '@/components/shared/content-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Toolbar } from '@/features/examination-management/components/shared/catalogue-page';
import {
  RowMenu,
  SearchField,
  SegmentedTabs,
  type RowAction,
} from '@/features/examination-management/components/shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
} from '@/features/examination-management/components/shared/data-list';
import { cn } from '@/lib/utils';

import {
  NO_FILTERS,
  type DeactivationRequest,
  type UserAction,
  type UserFilters,
  type UserList,
  type UserListQuery,
  type UserRow,
  type UserTab,
} from '../../api/contract';
import { useDeactivationRequests, useUserFilterOptions, useUserList } from '../../api/queries';
import { formatCount, plural } from '../../lib/format';
import { useUserPermissions } from '../../lib/permissions';
import { UserActionDialog, type ActionTarget } from '../user-action-dialog';
import {
  CannotDeactivateDialog,
  DeclineRequestDialog,
  ReviewRequestDialog,
} from './deactivation-dialogs';
import { FiltersDialog } from './filters-dialog';
import { activeFilterLabels, showingLine, usersFooter } from './list-summary';
import { ListError, ListState, NoUsersAccess } from './list-states';
import { RowChevron, USER_COLUMNS, profileHref, requestColumns } from './user-columns';

type Tab = UserTab | 'deactivation';

type Dialog =
  | { kind: 'filters' }
  | { kind: 'action'; action: UserAction; user: ActionTarget }
  | { kind: 'review' | 'decline'; request: DeactivationRequest }
  | { kind: 'approve'; request: DeactivationRequest }
  | { kind: 'cannot-approve'; request: DeactivationRequest; openTickets: string[] };

const SEARCH_DELAY_MS = 300;
const ANSWER_NOTE = 'every request gets an answer within 30 days';
/** Tab counts and header numbers come with every page; this one has no search or filters. */
const SUMMARY_QUERY: UserListQuery = { tab: 'all', search: '', filters: NO_FILTERS, page: 1 };

const targetOf = (person: { id?: string; userId?: string; name: string }): ActionTarget => ({
  id: person.userId ?? person.id ?? '',
  name: person.name,
  firstName: person.name.split(' ')[0] ?? person.name,
});

/** The search box's value, applied a moment after typing stops. */
function useSettledValue(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

function filterCount(filters: UserFilters): number {
  return Object.values(filters).filter(Boolean).length;
}

/** Users › All users: every candidate account, searchable, with the deactivation requests. */
export function UsersPage() {
  const { canView } = useUserPermissions();
  return canView ? (
    <UsersList />
  ) : (
    <>
      <UsersHeader summary={undefined} />
      <PageContent className="pt-4 md:pt-0">
        <ContentCard className="overflow-hidden">
          <NoUsersAccess />
        </ContentCard>
      </PageContent>
    </>
  );
}

function UsersHeader({ summary }: { summary: UserList | undefined }) {
  const all = summary?.counts.all;
  const badge =
    all === undefined ? null : all === 0 ? (
      <Badge tone="neutral" showDot className="max-md:hidden">
        No users yet
      </Badge>
    ) : (
      <Badge tone="success" showDot className="max-md:hidden">
        <span className="max-lg:hidden">{plural(all, 'user')}</span>
        <span className="lg:hidden">Live data</span>
      </Badge>
    );
  return (
    <PageHeader
      title="All users"
      description="Search, review and manage candidate accounts. Contact details stay masked."
      breadcrumb={[{ label: 'Users', href: '/users' }, { label: 'All users' }]}
      badge={badge}
      stats={
        summary
          ? [
              { label: 'Active this month', value: formatCount(summary.stats.activeThisMonth) },
              {
                label: 'Pending verification',
                value: formatCount(summary.stats.pendingVerification),
              },
              { label: 'Suspended', value: formatCount(summary.stats.suspended) },
            ]
          : undefined
      }
      showStatsOnPhone={false}
    />
  );
}

function UsersList() {
  const router = useRouter();
  const { canManage } = useUserPermissions();
  const [tab, setTab] = useState<Tab>('all');
  const [searchInput, setSearchInput] = useState('');
  const search = useSettledValue(searchInput);
  const [filters, setFilters] = useState<UserFilters>(NO_FILTERS);
  const [pageState, setPageState] = useState({ page: 1, key: '' });
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const isRequests = tab === 'deactivation';
  const usersTab: UserTab = isRequests ? 'all' : tab;
  // Changing the tab, search or filters starts again on page 1.
  const listKey = `${usersTab}|${search.trim()}|${JSON.stringify(filters)}`;
  const page = pageState.key === listKey ? pageState.page : 1;
  const query: UserListQuery = isRequests
    ? SUMMARY_QUERY
    : { tab: usersTab, search: search.trim(), filters, page };

  const list = useUserList(query);
  const requests = useDeactivationRequests();
  const options = useUserFilterOptions();
  const summary = list.data;
  const counts = summary?.counts;
  const filterLabels = activeFilterLabels(filters, options.data);
  const activeFilters = filterCount(filters);
  const close = () => setDialog(null);

  const openRequest = (userId: string) => {
    const request = requests.data?.find((r) => r.userId === userId);
    if (request) setDialog({ kind: 'review', request });
    else setTab('deactivation');
  };

  const actionsFor = (u: UserRow): RowAction[] => {
    const view: RowAction = {
      key: 'view',
      label: 'View profile',
      icon: UserRound,
      onSelect: () => router.push(profileHref(u.id)),
    };
    if (!canManage) return [view];
    const act = (action: UserAction) => () =>
      setDialog({ kind: 'action', action, user: targetOf(u) });
    switch (u.status) {
      case 'active':
        return [
          view,
          { key: 'block', label: 'Block', icon: Lock, tone: 'danger', onSelect: act('block') },
        ];
      case 'suspended':
        return [
          view,
          { key: 'reactivate', label: 'Reactivate', icon: RefreshCw, onSelect: act('reactivate') },
        ];
      case 'blocked':
        return [
          view,
          { key: 'unblock', label: 'Unblock', icon: RefreshCw, onSelect: act('unblock') },
        ];
      case 'deactivation-requested':
        return [
          view,
          {
            key: 'review',
            label: 'Review request',
            icon: Trash2,
            onSelect: () => openRequest(u.id),
          },
        ];
      default:
        return [view];
    }
  };

  const approve = (request: DeactivationRequest) =>
    setDialog(
      request.openTickets.length > 0
        ? { kind: 'cannot-approve', request, openTickets: request.openTickets }
        : { kind: 'approve', request },
    );

  return (
    <>
      <UsersHeader summary={summary} />
      <PageContent className="pt-4 md:pt-0">
        <ContentCard className="overflow-hidden shadow-elevation-sm">
          <Toolbar
            className="gap-3 lg:gap-4"
            tabs={
              <SegmentedTabs
                label="Accounts"
                value={tab}
                onChange={(next) => {
                  setTab(next);
                  setDialog(null);
                }}
                tabs={[
                  { key: 'all', label: 'All', count: counts?.all },
                  { key: 'suspended', label: 'Suspended', count: counts?.suspended },
                  { key: 'blocked', label: 'Blocked', count: counts?.blocked },
                  {
                    key: 'deactivation',
                    label: 'Account deactivation',
                    count: counts?.deactivation,
                  },
                ]}
              />
            }
          >
            <SearchField
              value={searchInput}
              onChange={setSearchInput}
              placeholder="Name, email or user ID"
              label="Search users"
            />
            {isRequests ? null : (
              <Button
                variant="secondary"
                onClick={() => setDialog({ kind: 'filters' })}
                aria-haspopup="dialog"
                className="shrink-0"
              >
                {activeFilters > 0 ? `Filters · ${activeFilters}` : 'Filters'}
              </Button>
            )}
          </Toolbar>

          <div key={tab} className="animate-in ease-ui-out animation-duration-200 fade-in-0">
            {isRequests ? (
              <RequestsTab
                requests={requests}
                search={search.trim()}
                onOpen={(request) => setDialog({ kind: 'review', request })}
                onClearSearch={() => setSearchInput('')}
              />
            ) : (
              <UsersTab
                list={list}
                tab={usersTab}
                page={page}
                search={search.trim()}
                filterLabels={filterLabels}
                onPage={(next) => setPageState({ page: next, key: listKey })}
                onOpen={(u) => router.push(profileHref(u.id))}
                menu={(u) => <RowMenu itemName={u.name} actions={actionsFor(u)} />}
                onClearSearch={() => setSearchInput('')}
                onClearFilters={() => setFilters(NO_FILTERS)}
              />
            )}
          </div>
        </ContentCard>
      </PageContent>

      {dialog?.kind === 'filters' ? (
        <FiltersDialog
          tab={usersTab}
          search={search.trim()}
          value={filters}
          onClose={close}
          onApply={(next) => {
            setFilters(next);
            close();
          }}
        />
      ) : null}
      {dialog?.kind === 'action' ? (
        <UserActionDialog action={dialog.action} user={dialog.user} onClose={close} />
      ) : null}
      {dialog?.kind === 'review' ? (
        <ReviewRequestDialog
          request={dialog.request}
          canManage={canManage}
          onClose={close}
          onDecline={() => setDialog({ kind: 'decline', request: dialog.request })}
          onApprove={() => approve(dialog.request)}
        />
      ) : null}
      {dialog?.kind === 'decline' ? (
        <DeclineRequestDialog request={dialog.request} onClose={close} />
      ) : null}
      {dialog?.kind === 'approve' ? (
        <UserActionDialog
          action="approve-deactivation"
          user={targetOf(dialog.request)}
          onClose={close}
          onBlocked={(openTickets) =>
            setDialog({ kind: 'cannot-approve', request: dialog.request, openTickets })
          }
        />
      ) : null}
      {dialog?.kind === 'cannot-approve' ? (
        <CannotDeactivateDialog
          request={dialog.request}
          openTickets={dialog.openTickets}
          onClose={close}
        />
      ) : null}
    </>
  );
}

type ListQueryResult = ReturnType<typeof useUserList>;

function UsersTab({
  list,
  tab,
  page,
  search,
  filterLabels,
  onPage,
  onOpen,
  menu,
  onClearSearch,
  onClearFilters,
}: {
  list: ListQueryResult;
  tab: UserTab;
  page: number;
  search: string;
  filterLabels: ReadonlyArray<string>;
  onPage: (page: number) => void;
  onOpen: (user: UserRow) => void;
  menu: (user: UserRow) => ReactNode;
  onClearSearch: () => void;
  onClearFilters: () => void;
}) {
  if (list.isPending) return <ListSkeleton columns={USER_COLUMNS} label="Loading users…" />;
  const data = list.data;
  const isStale = list.isPlaceholderData;

  let empty: ReactNode = null;
  if (list.isError) {
    empty = (
      <ListError
        title="We couldn’t load users"
        error={list.error}
        onRetry={() => void list.refetch()}
        isRetrying={list.isFetching}
      />
    );
  } else if (search) {
    empty = (
      <ListState
        icon={SearchX}
        title={`No users match “${search}”`}
        description="Check the spelling. Emails and user IDs must match exactly."
        action={
          <Button variant="secondary" onClick={onClearSearch}>
            Clear search
          </Button>
        }
      />
    );
  } else if (filterLabels.length > 0) {
    const count = filterLabels.length;
    empty = (
      <ListState
        icon={SearchX}
        title="No users match these filters"
        description={`${count === 1 ? '1 filter is' : `${count} filters are`} on: ${filterLabels.join(', ')}.`}
        action={
          <Button variant="secondary" onClick={onClearFilters}>
            Clear filters
          </Button>
        }
      />
    );
  } else if (tab === 'blocked') {
    empty = (
      <ListState
        icon={SearchX}
        title="No one is blocked"
        description="People you block show here."
      />
    );
  } else if (tab === 'suspended') {
    empty = (
      <ListState
        icon={SearchX}
        title="No one is suspended"
        description="Accounts the safety rules suspend show here."
      />
    );
  } else {
    empty = (
      <ListState
        icon={FolderPlus}
        tone="brand"
        title="No one has signed up yet"
        description="Candidates show here as soon as they make an account."
      />
    );
  }

  const rows = list.isError || !data ? [] : data.items;
  return (
    <div
      aria-busy={isStale || undefined}
      className={cn('transition-opacity duration-200', isStale && 'opacity-60')}
    >
      <DataList
        label="Users"
        columns={USER_COLUMNS}
        rows={rows}
        rowKey={(u) => u.id}
        menu={menu}
        onRowClick={onOpen}
        empty={empty}
      />
      {data && rows.length > 0 ? (
        <Pagination
          page={data.page}
          pageCount={Math.max(1, Math.ceil(data.total / data.pageSize))}
          onChange={onPage}
          summary={usersFooter(tab, page, data.pageSize, rows.length, data.total, filterLabels)}
          className="max-md:flex-col max-md:items-start"
        />
      ) : null}
    </div>
  );
}

function RequestsTab({
  requests,
  search,
  onOpen,
  onClearSearch,
}: {
  requests: ReturnType<typeof useDeactivationRequests>;
  search: string;
  onOpen: (request: DeactivationRequest) => void;
  onClearSearch: () => void;
}) {
  const columns = requestColumns(onOpen);
  if (requests.isPending) return <ListSkeleton columns={columns} label="Loading requests…" />;

  const all = requests.data ?? [];
  const term = search.toLowerCase();
  const visible = term
    ? all.filter((r) => r.name.toLowerCase().includes(term) || r.reference.toLowerCase() === term)
    : all;

  const empty = requests.isError ? (
    <ListError
      title="We couldn’t load deactivation requests"
      error={requests.error}
      onRetry={() => void requests.refetch()}
      isRetrying={requests.isFetching}
    />
  ) : all.length === 0 ? (
    <ListState
      icon={SearchX}
      title="No deactivation requests"
      description="When someone asks to deactivate their account, it shows here."
    />
  ) : (
    <ListState
      icon={SearchX}
      title={`No requests match “${search}”`}
      description="Search by name or user ID."
      action={
        <Button variant="secondary" onClick={onClearSearch}>
          Clear search
        </Button>
      }
    />
  );

  return (
    <>
      <DataList
        label="Deactivation requests"
        columns={columns}
        rows={requests.isError ? [] : visible}
        rowKey={(r) => r.userId}
        menu={() => <RowChevron />}
        onRowClick={onOpen}
        empty={empty}
      />
      {!requests.isError && visible.length > 0 ? (
        <p className="flex min-h-11 items-center px-5 py-3 text-caption text-fg-secondary">
          {showingLine(1, visible.length, visible.length, 'request', [ANSWER_NOTE])}
        </p>
      ) : null}
    </>
  );
}
