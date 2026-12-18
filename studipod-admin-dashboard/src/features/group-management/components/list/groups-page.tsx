'use client';

import { FolderPlus, PauseCircle, PlayCircle, SearchX, Trash2, UsersRound } from 'lucide-react';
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
  type RowAction,
} from '@/features/examination-management/components/shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
} from '@/features/examination-management/components/shared/data-list';
import { useUserFilterOptions } from '@/features/user-management/api/queries';
import { ListError, ListState } from '@/features/user-management/components/list/list-states';
import { cn } from '@/lib/utils';

import {
  DEFAULT_GROUP_QUERY,
  GROUP_VISIBILITIES,
  type GroupAction,
  type GroupFilter,
  type GroupListQuery,
  type GroupPage,
  type GroupRow,
  type GroupVisibility,
} from '../../api/contract';
import { useGroupList } from '../../api/queries';
import { VISIBILITY_LABELS, actionsFor, formatCount, plural } from '../../lib/format';
import { useGroupPermissions } from '../../lib/permissions';
import { GroupActionDialog } from '../group-action-dialog';
import { GROUPS_CRUMB, NoGroupsAccess, groupHref } from '../groups-ui';
import { GROUP_COLUMNS } from './group-columns';

const SEARCH_DELAY_MS = 300;
const ANY = '';

/** "Showing 1–20 of 46 groups" (or "Showing 3 of 3 groups" on one page). */
export function groupsFooter(page: number, pageSize: number, shown: number, total: number) {
  const from = (page - 1) * pageSize + 1;
  const to = from + shown - 1;
  const range =
    from === 1 && to === total ? formatCount(total) : `${formatCount(from)}–${formatCount(to)}`;
  return `Showing ${range} of ${plural(total, 'group')}`;
}

/** Sidebar › Study groups: every group, searchable and filterable, with what can be done. */
export function GroupsPage() {
  const { canView } = useGroupPermissions();
  return canView ? (
    <GroupsList />
  ) : (
    <>
      <GroupsHeader summary={undefined} />
      <PageContent className="pt-4 md:pt-0">
        <NoGroupsAccess />
      </PageContent>
    </>
  );
}

function GroupsHeader({ summary }: { summary: GroupPage | undefined }) {
  const all = summary?.counts.all;
  const badge =
    all === undefined ? null : (
      <Badge tone={all === 0 ? 'neutral' : 'success'} showDot className="max-md:hidden">
        {all === 0 ? 'No groups yet' : plural(all, 'group')}
      </Badge>
    );
  return (
    <PageHeader
      title="Study groups"
      description="Groups candidates create to prepare together. Message contents stay private."
      breadcrumb={[GROUPS_CRUMB]}
      badge={badge}
      stats={
        summary
          ? [
              { label: 'Active', value: formatCount(summary.counts.active) },
              { label: 'Suspended', value: formatCount(summary.counts.suspended) },
            ]
          : undefined
      }
      showStatsOnPhone={false}
    />
  );
}

type Dialog = { action: GroupAction; group: GroupRow } | null;

function GroupsList() {
  const router = useRouter();
  const { canManage, canListExams } = useGroupPermissions();
  const [status, setStatus] = useState<GroupFilter>('all');
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, SEARCH_DELAY_MS).trim();
  const [examId, setExamId] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<GroupVisibility | null>(null);
  const [pageState, setPageState] = useState({ page: 1, key: '' });
  const [dialog, setDialog] = useState<Dialog>(null);

  // Changing the tab, search or filters starts again on page 1.
  const listKey = `${status}|${search}|${examId ?? ''}|${visibility ?? ''}`;
  const page = pageState.key === listKey ? pageState.page : 1;
  const query: GroupListQuery = { status, search, examId, visibility, page };
  const list = useGroupList(query);
  const summary = useGroupList(DEFAULT_GROUP_QUERY);
  const exams = useUserFilterOptions(canListExams);
  const counts = list.data?.counts;

  const examOptions = [
    { value: ANY, label: 'All exams' },
    ...(exams.data?.exams ?? []).map((exam) => ({ value: exam.value, label: exam.label })),
  ];
  const visibilityOptions = [
    { value: ANY, label: 'Any visibility' },
    ...GROUP_VISIBILITIES.map((value) => ({ value, label: VISIBILITY_LABELS[value] })),
  ];
  const filterLabels = [
    examId ? (examOptions.find((o) => o.value === examId)?.label ?? examId) : null,
    visibility ? VISIBILITY_LABELS[visibility] : null,
  ].filter((label): label is string => label !== null);

  const rowActions = (group: GroupRow): RowAction[] => {
    const view: RowAction = {
      key: 'view',
      label: 'View group',
      icon: UsersRound,
      onSelect: () => router.push(groupHref(group.id)),
    };
    if (!canManage) return [view];
    const allowed = actionsFor(group.status);
    const open = (action: GroupAction) => () => setDialog({ action, group });
    return [
      view,
      ...(allowed.includes('suspend')
        ? [{ key: 'suspend', label: 'Suspend', icon: PauseCircle, onSelect: open('suspend') }]
        : []),
      ...(allowed.includes('restore')
        ? [{ key: 'restore', label: 'Restore', icon: PlayCircle, onSelect: open('restore') }]
        : []),
      ...(allowed.includes('delete')
        ? [
            {
              key: 'delete',
              label: 'Delete',
              icon: Trash2,
              tone: 'danger' as const,
              onSelect: open('delete'),
            },
          ]
        : []),
    ];
  };

  return (
    <>
      <GroupsHeader summary={summary.data} />
      <PageContent className="pt-4 md:pt-0">
        <ContentCard className="overflow-hidden shadow-elevation-sm">
          <Toolbar
            className="gap-3 lg:gap-4"
            tabs={
              <SegmentedTabs
                label="Group status"
                value={status}
                onChange={setStatus}
                tabs={[
                  { key: 'all', label: 'All', count: counts?.all },
                  { key: 'active', label: 'Active', count: counts?.active },
                  { key: 'suspended', label: 'Suspended', count: counts?.suspended },
                  { key: 'deleted', label: 'Deleted', count: counts?.deleted },
                ]}
              />
            }
          >
            <SearchField
              value={searchInput}
              onChange={setSearchInput}
              placeholder="Group, group admin or user ID"
              label="Search groups"
            />
            {canListExams ? (
              <FilterMenu
                label="Exam"
                phoneLabel="Exam"
                options={examOptions}
                value={examId ?? ANY}
                onChange={(next) => setExamId(next || null)}
                width={260}
              />
            ) : null}
            <FilterMenu
              label="Visibility"
              phoneLabel="Visibility"
              options={visibilityOptions}
              value={visibility ?? ANY}
              onChange={(next) => setVisibility((next || null) as GroupVisibility | null)}
            />
          </Toolbar>

          <div
            key={status}
            className="animate-in ease-ui-out animation-duration-200 slide-in-from-bottom-1"
          >
            <GroupsTable
              list={list}
              status={status}
              page={page}
              search={search}
              filterLabels={filterLabels}
              onPage={(next) => setPageState({ page: next, key: listKey })}
              onOpen={(group) => router.push(groupHref(group.id))}
              menu={(group) => <RowMenu itemName={group.name} actions={rowActions(group)} />}
              onClearSearch={() => setSearchInput('')}
              onClearFilters={() => {
                setExamId(null);
                setVisibility(null);
              }}
            />
          </div>
        </ContentCard>
      </PageContent>

      {dialog ? (
        <GroupActionDialog
          action={dialog.action}
          group={dialog.group}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </>
  );
}

const EMPTY_TABS: Record<Exclude<GroupFilter, 'all'>, { title: string; description: string }> = {
  active: {
    title: 'No active groups',
    description: 'Groups show here while their members can use them.',
  },
  suspended: {
    title: 'No suspended groups',
    description: 'Groups you suspend show here until they’re restored.',
  },
  deleted: {
    title: 'No deleted groups',
    description: 'Groups deleted by their group admin or by StudiPod show here.',
  },
};

function GroupsTable({
  list,
  status,
  page,
  search,
  filterLabels,
  onPage,
  onOpen,
  menu,
  onClearSearch,
  onClearFilters,
}: {
  list: ReturnType<typeof useGroupList>;
  status: GroupFilter;
  page: number;
  search: string;
  filterLabels: ReadonlyArray<string>;
  onPage: (page: number) => void;
  onOpen: (group: GroupRow) => void;
  menu: (group: GroupRow) => ReactNode;
  onClearSearch: () => void;
  onClearFilters: () => void;
}) {
  if (list.isPending) return <ListSkeleton columns={GROUP_COLUMNS} label="Loading groups…" />;
  const data = list.data;

  let empty: ReactNode;
  if (list.isError) {
    empty = (
      <ListError
        title="We couldn’t load study groups"
        error={list.error}
        onRetry={() => void list.refetch()}
        isRetrying={list.isFetching}
      />
    );
  } else if (search) {
    empty = (
      <ListState
        icon={SearchX}
        title={`No groups match “${search}”`}
        description="Search by group name, or the group admin’s name, email or user ID. Emails and user IDs must match exactly."
        action={
          <Button variant="secondary" onClick={onClearSearch}>
            Clear search
          </Button>
        }
      />
    );
  } else if (filterLabels.length > 0) {
    empty = (
      <ListState
        icon={SearchX}
        title="No groups match these filters"
        description={`Filters on: ${filterLabels.join(', ')}.`}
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
        icon={FolderPlus}
        tone="brand"
        title="No study groups yet"
        description="Groups show here as soon as a candidate on Plus creates one."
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
        label="Study groups"
        columns={GROUP_COLUMNS}
        rows={rows}
        rowKey={(group) => group.id}
        menu={menu}
        onRowClick={onOpen}
        empty={empty}
      />
      {data && rows.length > 0 ? (
        <Pagination
          page={data.page}
          pageCount={Math.max(1, Math.ceil(data.total / data.pageSize))}
          onChange={onPage}
          summary={[
            groupsFooter(page, data.pageSize, rows.length, data.total),
            ...(filterLabels.length > 0 ? [filterLabels.join(', ')] : []),
          ].join(' · ')}
          className="max-md:flex-col max-md:items-start"
        />
      ) : null}
    </div>
  );
}
