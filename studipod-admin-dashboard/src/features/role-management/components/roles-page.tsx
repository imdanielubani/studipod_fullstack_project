'use client';

import { Plus, SearchX, ShieldCheck, ShieldPlus } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { ContentCard } from '@/components/shared/content-state';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';
import { Toolbar } from '@/features/examination-management/components/shared/catalogue-page';
import { RowMenu, SearchField } from '@/features/examination-management/components/shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';
import {
  formatCount,
  formatDay,
  pageSummary,
  plural,
} from '@/features/administrator-management/lib/format';
import { useTeamPermissions } from '@/features/administrator-management/lib/permissions';
import {
  NoTeamAccess,
  ROLES_CRUMB,
  roleHref,
} from '@/features/administrator-management/components/team-ui';
import { ListError, ListState } from '@/features/user-management/components/list/list-states';
import { cn } from '@/lib/utils';

import { ROLE_LIMITS, type RoleRow } from '../api/contract';
import { useRoleList } from '../api/queries';

const SEARCH_DELAY_MS = 300;
export const NEW_ROLE_HREF = '/roles-permissions/new' as Route;

const LINK =
  'rounded-sm underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none';

export const ROLE_COLUMNS: ReadonlyArray<Column<RoleRow>> = [
  {
    key: 'role',
    header: 'Role',
    width: 360,
    cell: (role) => (
      <TwoLine
        primary={
          <span className="flex min-w-0 items-center gap-2">
            <Link href={roleHref(role.id)} className={cn('truncate', LINK)}>
              {role.name}
            </Link>
            {role.isSystem ? <Badge tone="brand">Built in</Badge> : null}
            {role.isYours ? <Badge tone="neutral">Your role</Badge> : null}
          </span>
        }
        secondary={role.description ?? 'No description'}
      />
    ),
  },
  {
    key: 'members',
    header: 'Members',
    width: 140,
    cell: (role) => plural(role.memberCount, 'person', 'people'),
  },
  {
    key: 'permissions',
    header: 'Permissions',
    width: 200,
    cell: (role) => (
      <span className="flex flex-wrap items-center gap-1.5">
        {formatCount(role.permissionCount)}
        {role.sensitivePermissionCount > 0 ? (
          <Badge tone="warning">{formatCount(role.sensitivePermissionCount)} sensitive</Badge>
        ) : null}
      </span>
    ),
  },
  {
    key: 'updated',
    header: 'Last changed',
    cell: (role) => <span className="text-fg-secondary">{formatDay(role.updatedAt)}</span>,
    hideOnPhone: true,
  },
];

/** Platform › Roles & permissions: every role, how many people hold it and what it allows. */
export function RolesPage() {
  const router = useRouter();
  const { canView, canManage } = useTeamPermissions();
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, SEARCH_DELAY_MS).trim();
  const [pageState, setPageState] = useState({ page: 1, key: '' });
  const page = pageState.key === search ? pageState.page : 1;
  const list = useRoleList({ search, page }, canView);

  const newButton = canManage ? (
    <Link href={NEW_ROLE_HREF} className={buttonVariants()}>
      <Plus aria-hidden className="size-4" />
      New role
    </Link>
  ) : null;

  return (
    <>
      <PageHeader
        title="Roles & permissions"
        description="Roles group what administrators can see and do. Built-in roles can’t be changed."
        breadcrumb={[{ label: 'Admin & Security' }, { label: ROLES_CRUMB.label }]}
        badge={
          list.data ? (
            <Badge tone="success" showDot className="max-md:hidden">
              {plural(list.data.total, 'role')}
            </Badge>
          ) : null
        }
        actions={canView ? newButton : null}
        actionsFromDesktop
      />
      <PageContent className="pt-4 md:pt-0">
        {!canView ? (
          <NoTeamAccess />
        ) : (
          <ContentCard className="overflow-hidden shadow-elevation-sm">
            <Toolbar
              className="gap-3 lg:gap-4"
              action={newButton}
              tabs={
                <p className="text-body-md font-semibold text-fg max-lg:pb-3">
                  {list.data ? plural(list.data.total, 'role') : 'Roles'}
                </p>
              }
            >
              <SearchField
                value={searchInput}
                onChange={(next) => setSearchInput(next.slice(0, ROLE_LIMITS.search))}
                placeholder="Role name"
                label="Search roles"
              />
            </Toolbar>
            <RolesTable
              list={list}
              search={search}
              page={page}
              onPage={(next) => setPageState({ page: next, key: search })}
              onOpen={(role) => router.push(roleHref(role.id))}
              onClearSearch={() => setSearchInput('')}
              canManage={canManage}
            />
          </ContentCard>
        )}
      </PageContent>
    </>
  );
}

function RolesTable({
  list,
  search,
  page,
  onPage,
  onOpen,
  onClearSearch,
  canManage,
}: {
  list: ReturnType<typeof useRoleList>;
  search: string;
  page: number;
  onPage: (page: number) => void;
  onOpen: (role: RoleRow) => void;
  onClearSearch: () => void;
  canManage: boolean;
}) {
  if (list.isPending) return <ListSkeleton columns={ROLE_COLUMNS} label="Loading roles…" />;
  const data = list.data;
  let empty: ReactNode;
  if (list.isError) {
    empty = (
      <ListError
        title="We couldn’t load roles"
        error={list.error}
        onRetry={() => void list.refetch()}
        isRetrying={list.isFetching}
      />
    );
  } else if (search) {
    empty = (
      <ListState
        icon={SearchX}
        title={`No roles match “${search}”`}
        description="Search by role name."
        action={
          <Button variant="secondary" onClick={onClearSearch}>
            Clear search
          </Button>
        }
      />
    );
  } else {
    empty = (
      <ListState
        icon={ShieldPlus}
        tone="brand"
        title="No roles yet"
        description="Create a role to give people exactly the access they need."
        action={
          canManage ? (
            <Link href={NEW_ROLE_HREF} className={buttonVariants()}>
              New role
            </Link>
          ) : undefined
        }
      />
    );
  }
  const rows = list.isError || !data ? [] : data.items;
  return (
    <div
      aria-busy={list.isPlaceholderData || undefined}
      className={cn('transition-opacity duration-200', list.isPlaceholderData && 'opacity-60')}
    >
      <DataList
        label="Roles"
        columns={ROLE_COLUMNS}
        rows={rows}
        rowKey={(role) => role.id}
        onRowClick={onOpen}
        menu={(role) => (
          <RowMenu
            itemName={role.name}
            actions={[
              {
                key: 'view',
                label: role.isSystem || !canManage ? 'View role' : 'View or edit',
                icon: ShieldCheck,
                onSelect: () => onOpen(role),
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
          summary={pageSummary(page, data.pageSize, rows.length, data.total, 'role')}
          className="max-md:flex-col max-md:items-start"
        />
      ) : null}
    </div>
  );
}
