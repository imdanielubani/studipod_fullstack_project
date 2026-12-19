'use client';

import { SearchX, UserPlus, UserRound, UsersRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { ContentCard } from '@/components/shared/content-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';
import { Toolbar } from '@/features/examination-management/components/shared/catalogue-page';
import {
  FilterMenu,
  RowMenu,
  SearchField,
  SegmentedTabs,
} from '@/features/examination-management/components/shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
} from '@/features/examination-management/components/shared/data-list';
import { useAllRoles } from '@/features/role-management/api/queries';
import { ListError, ListState } from '@/features/user-management/components/list/list-states';
import { cn } from '@/lib/utils';

import {
  DEFAULT_ADMINISTRATOR_QUERY,
  TEAM_LIMITS,
  type AdministratorFilter,
  type AdministratorListQuery,
  type AdministratorPage,
  type AdministratorRow,
} from '../../api/contract';
import { useAdministratorList } from '../../api/queries';
import { formatCount, pageSummary, plural } from '../../lib/format';
import { useTeamPermissions } from '../../lib/permissions';
import { ADMINS_CRUMB, NoTeamAccess, administratorHref } from '../team-ui';
import { ADMINISTRATOR_COLUMNS } from './administrator-columns';
import { InviteDialog } from './invite-dialog';

const SEARCH_DELAY_MS = 300;
const ANY = '';

/** Platform › Admin users: everyone who can use the console, their roles and invitations. */
export function AdministratorsPage() {
  const { canView } = useTeamPermissions();
  return canView ? (
    <AdministratorsList />
  ) : (
    <>
      <AdministratorsHeader summary={undefined} action={null} />
      <PageContent className="pt-4 md:pt-0">
        <NoTeamAccess />
      </PageContent>
    </>
  );
}

function AdministratorsHeader({
  summary,
  action,
}: {
  summary: AdministratorPage | undefined;
  action: ReactNode;
}) {
  const all = summary?.counts.all;
  return (
    <PageHeader
      title="Admin users"
      description="Everyone who can sign in to StudiPod Admin, their roles and pending invitations."
      breadcrumb={[{ label: 'Admin & Security' }, { label: ADMINS_CRUMB.label }]}
      badge={
        all === undefined ? null : (
          <Badge tone="success" showDot className="max-md:hidden">
            {plural(all, 'administrator')}
          </Badge>
        )
      }
      stats={
        summary
          ? [
              { label: 'Active', value: formatCount(summary.counts.active) },
              { label: 'Invited', value: formatCount(summary.counts.invited) },
              { label: 'Suspended', value: formatCount(summary.counts.suspended) },
            ]
          : undefined
      }
      showStatsOnPhone={false}
      actions={action}
      actionsFromDesktop
    />
  );
}

function AdministratorsList() {
  const router = useRouter();
  const { canManage } = useTeamPermissions();
  const [status, setStatus] = useState<AdministratorFilter>('all');
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, SEARCH_DELAY_MS).trim();
  const [roleId, setRoleId] = useState<string | null>(null);
  const [pageState, setPageState] = useState({ page: 1, key: '' });
  const [isInviting, setIsInviting] = useState(false);

  // Changing the tab, search or role starts again on page 1.
  const listKey = `${status}|${search}|${roleId ?? ''}`;
  const page = pageState.key === listKey ? pageState.page : 1;
  const query: AdministratorListQuery = { status, search, roleId, page };
  const list = useAdministratorList(query);
  const summary = useAdministratorList(DEFAULT_ADMINISTRATOR_QUERY);
  const roles = useAllRoles();
  const counts = list.data?.counts;

  const roleOptions = [
    { value: ANY, label: 'All roles' },
    ...(roles.data?.items ?? []).map((role) => ({
      value: role.id,
      label: role.name,
      count: role.memberCount,
    })),
  ];
  const roleLabel = roleId
    ? (roleOptions.find((option) => option.value === roleId)?.label ?? 'One role')
    : null;

  const inviteButton = canManage ? (
    <Button onClick={() => setIsInviting(true)}>
      <UserPlus aria-hidden className="size-4" />
      Invite a user
    </Button>
  ) : null;

  return (
    <>
      <AdministratorsHeader summary={summary.data} action={inviteButton} />
      <PageContent className="pt-4 md:pt-0">
        <ContentCard className="overflow-hidden shadow-elevation-sm">
          <Toolbar
            className="gap-3 lg:gap-4"
            action={inviteButton}
            tabs={
              <SegmentedTabs
                label="Administrator status"
                value={status}
                onChange={setStatus}
                tabs={[
                  { key: 'all', label: 'All', count: counts?.all },
                  { key: 'active', label: 'Active', count: counts?.active },
                  { key: 'invited', label: 'Invited', count: counts?.invited },
                  { key: 'suspended', label: 'Suspended', count: counts?.suspended },
                  { key: 'no_role', label: 'No role', count: counts?.noRole },
                ]}
              />
            }
          >
            <SearchField
              value={searchInput}
              onChange={(next) => setSearchInput(next.slice(0, TEAM_LIMITS.search))}
              placeholder="Name or email"
              label="Search administrators"
            />
            <FilterMenu
              label="Role"
              phoneLabel="Role"
              options={roleOptions}
              value={roleId ?? ANY}
              onChange={(next) => setRoleId(next || null)}
            />
          </Toolbar>

          <div
            key={status}
            className="animate-in ease-ui-out animation-duration-200 slide-in-from-bottom-1"
          >
            <AdministratorsTable
              list={list}
              status={status}
              search={search}
              roleLabel={roleLabel}
              page={page}
              onPage={(next) => setPageState({ page: next, key: listKey })}
              onOpen={(row) => router.push(administratorHref(row.id))}
              onClearSearch={() => setSearchInput('')}
              onClearRole={() => setRoleId(null)}
              onInvite={canManage ? () => setIsInviting(true) : null}
            />
          </div>
        </ContentCard>
      </PageContent>

      {isInviting ? <InviteDialog onClose={() => setIsInviting(false)} /> : null}
    </>
  );
}

const EMPTY_TABS: Record<
  Exclude<AdministratorFilter, 'all'>,
  { title: string; description: string }
> = {
  active: {
    title: 'No active administrators',
    description: 'People show here once they set their password and have a role.',
  },
  invited: {
    title: 'No pending invitations',
    description: 'People you invite show here until they set their password.',
  },
  suspended: {
    title: 'No suspended administrators',
    description: 'People you suspend show here until they’re reactivated.',
  },
  no_role: {
    title: 'Nobody is waiting for a role',
    description: 'Staff who sign in without a role and ask for access show here.',
  },
};

function AdministratorsTable({
  list,
  status,
  search,
  roleLabel,
  page,
  onPage,
  onOpen,
  onClearSearch,
  onClearRole,
  onInvite,
}: {
  list: ReturnType<typeof useAdministratorList>;
  status: AdministratorFilter;
  search: string;
  roleLabel: string | null;
  page: number;
  onPage: (page: number) => void;
  onOpen: (row: AdministratorRow) => void;
  onClearSearch: () => void;
  onClearRole: () => void;
  onInvite: (() => void) | null;
}) {
  if (list.isPending) {
    return <ListSkeleton columns={ADMINISTRATOR_COLUMNS} label="Loading administrators…" />;
  }
  const data = list.data;

  let empty: ReactNode;
  if (list.isError) {
    empty = (
      <ListError
        title="We couldn’t load administrators"
        error={list.error}
        onRetry={() => void list.refetch()}
        isRetrying={list.isFetching}
      />
    );
  } else if (search) {
    empty = (
      <ListState
        icon={SearchX}
        title={`No administrators match “${search}”`}
        description="Search by full name or work email."
        action={
          <Button variant="secondary" onClick={onClearSearch}>
            Clear search
          </Button>
        }
      />
    );
  } else if (roleLabel) {
    empty = (
      <ListState
        icon={SearchX}
        title={`Nobody here has the ${roleLabel} role`}
        description="Try another role or tab."
        action={
          <Button variant="secondary" onClick={onClearRole}>
            Clear role
          </Button>
        }
      />
    );
  } else if (status !== 'all') {
    empty = <ListState icon={UsersRound} {...EMPTY_TABS[status]} />;
  } else {
    empty = (
      <ListState
        icon={UserPlus}
        tone="brand"
        title="No administrators yet"
        description="Invite the people who help run StudiPod."
        action={onInvite ? <Button onClick={onInvite}>Invite a user</Button> : undefined}
      />
    );
  }

  const rows = list.isError || !data ? [] : data.items;
  const isStale = list.isPlaceholderData;
  return (
    <div
      aria-busy={isStale || undefined}
      className={cn('transition-opacity duration-200', isStale && 'opacity-60')}
    >
      <DataList
        label="Administrators"
        columns={ADMINISTRATOR_COLUMNS}
        rows={rows}
        rowKey={(row) => row.id}
        onRowClick={onOpen}
        menu={(row) => (
          <RowMenu
            itemName={row.fullName}
            actions={[
              {
                key: 'view',
                label: 'View profile',
                icon: UserRound,
                onSelect: () => onOpen(row),
              },
            ]}
          />
        )}
        empty={empty}
      />
      {data && rows.length > 0 ? (
        <Pagination
          page={data.page}
          pageCount={Math.max(1, Math.ceil(data.total / data.pageSize))}
          onChange={onPage}
          summary={[
            pageSummary(page, data.pageSize, rows.length, data.total, 'administrator'),
            ...(roleLabel ? [roleLabel] : []),
          ].join(' · ')}
          className="max-md:flex-col max-md:items-start"
        />
      ) : null}
    </div>
  );
}
