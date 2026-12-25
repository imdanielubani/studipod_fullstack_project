'use client';

import { Download, Eye, EyeOff, FilePlus2, FolderOpen, RotateCcw, SearchX } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { ContentCard } from '@/components/shared/content-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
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
import { ListError, ListState } from '@/features/user-management/components/list/list-states';
import { cn } from '@/lib/utils';

import {
  DEFAULT_RESOURCE_QUERY,
  RESOURCE_KINDS,
  type ResourceFilter,
  type ResourceKind,
  type ResourceListQuery,
  type ResourcePage,
  type ResourceRow,
  type ResourceSort,
  type ResourceSourceFilter,
} from '../../api/contract';
import { useDownloadResource, useResourceList, useResourceOptions } from '../../api/queries';
import { KIND_LABELS, formatCount, plural } from '../../lib/format';
import { useResourcePermissions } from '../../lib/permissions';
import { AddResourceDialog } from '../add-resource-dialog';
import { RemoveRestoreDialog } from '../resource-dialogs';
import { NoResourcesAccess, REPORTED_CRUMB, RESOURCES_CRUMB, resourceHref } from '../resources-ui';
import { RESOURCE_COLUMNS } from './resource-columns';

const SEARCH_DELAY_MS = 300;
const ANY = '';

const SOURCE_LABELS: Record<ResourceSourceFilter, string> = {
  admin: 'StudiPod team',
  user: 'Candidates',
};
const SORT_LABELS: Record<ResourceSort, string> = {
  newest: 'Newest first',
  downloads: 'Most downloaded',
};

/** "Showing 1–20 of 46 resources" (or "Showing 3 of 3 resources" on one page). */
export function resourcesFooter(page: number, pageSize: number, shown: number, total: number) {
  const from = (page - 1) * pageSize + 1;
  const to = from + shown - 1;
  const range =
    from === 1 && to === total ? formatCount(total) : `${formatCount(from)}–${formatCount(to)}`;
  return `Showing ${range} of ${plural(total, 'resource')}`;
}

type Variant = 'library' | 'reported';

/**
 * Sidebar › Resource library: every resource candidates and the StudiPod team added, with
 * downloads and reports. "Reported resources" is the same list opened on the Reported tab.
 */
export function ResourcesPage({ variant = 'library' }: { variant?: Variant }) {
  const { canView } = useResourcePermissions();
  return canView ? (
    <ResourcesList variant={variant} />
  ) : (
    <>
      <ResourcesHeader variant={variant} summary={undefined} action={null} />
      <PageContent className="pt-4 md:pt-0">
        <NoResourcesAccess />
      </PageContent>
    </>
  );
}

function ResourcesHeader({
  variant,
  summary,
  action,
}: {
  variant: Variant;
  summary: ResourcePage | undefined;
  action: ReactNode;
}) {
  const counts = summary?.counts;
  const isReported = variant === 'reported';
  const badge =
    counts === undefined ? null : (
      <Badge
        tone={isReported ? (counts.reported > 0 ? 'warning' : 'neutral') : 'success'}
        showDot
        className="max-md:hidden"
      >
        {isReported
          ? counts.reported === 0
            ? 'Nothing reported'
            : `${plural(counts.reported, 'resource')} reported`
          : plural(counts.all, 'resource')}
      </Badge>
    );
  return (
    <PageHeader
      title={isReported ? 'Reported resources' : 'Resource library'}
      description={
        isReported
          ? 'Resources candidates reported. Resolve each report, and remove the resource if it breaks the rules.'
          : 'PDF, Word and PowerPoint files for each exam. Candidates and the StudiPod team add them; there is no approval step.'
      }
      breadcrumb={
        isReported ? [RESOURCES_CRUMB, { label: REPORTED_CRUMB.label }] : [RESOURCES_CRUMB]
      }
      badge={badge}
      stats={
        counts
          ? [
              { label: 'Live', value: formatCount(counts.live) },
              { label: 'Removed', value: formatCount(counts.removed) },
              { label: 'Reported', value: formatCount(counts.reported) },
            ]
          : undefined
      }
      showStatsOnPhone={false}
      actions={action}
      actionsFromDesktop
    />
  );
}

type Dialog = { kind: 'remove' | 'restore'; resource: ResourceRow } | { kind: 'add' } | null;

function ResourcesList({ variant }: { variant: Variant }) {
  const router = useRouter();
  const { canManage } = useResourcePermissions();
  const [status, setStatus] = useState<ResourceFilter>(variant === 'reported' ? 'reported' : 'all');
  const [searchInput, setSearchInput] = useState('');
  const [uploaderInput, setUploaderInput] = useState('');
  const search = useDebouncedValue(searchInput, SEARCH_DELAY_MS).trim();
  const uploader = useDebouncedValue(uploaderInput, SEARCH_DELAY_MS).trim();
  const [examId, setExamId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [type, setType] = useState<ResourceKind | null>(null);
  const [source, setSource] = useState<ResourceSourceFilter | null>(null);
  const [sort, setSort] = useState<ResourceSort>('newest');
  const [pageState, setPageState] = useState({ page: 1, key: '' });
  const [dialog, setDialog] = useState<Dialog>(null);

  // Changing the tab, searches, filters or order starts again on page 1.
  const listKey = [status, search, uploader, examId, categoryId, type, source, sort].join('|');
  const page = pageState.key === listKey ? pageState.page : 1;
  const query: ResourceListQuery = {
    status,
    search,
    uploader,
    examId,
    categoryId,
    type,
    source,
    sort,
    page,
  };
  const list = useResourceList(query);
  const summary = useResourceList(DEFAULT_RESOURCE_QUERY);
  const options = useResourceOptions();
  const download = useDownloadResource();
  const counts = list.data?.counts;

  const examOptions = [
    { value: ANY, label: 'All exams' },
    ...(options.data?.exams ?? []).map((exam) => ({ value: exam.id, label: exam.name })),
  ];
  const categoryOptions = [
    { value: ANY, label: 'All categories' },
    ...(options.data?.categories ?? []).map((item) => ({ value: item.id, label: item.name })),
  ];
  const typeOptions = [
    { value: ANY, label: 'Any file type' },
    ...RESOURCE_KINDS.map((value) => ({ value, label: KIND_LABELS[value] })),
  ];
  const sourceOptions = [
    { value: ANY, label: 'Anyone' },
    ...(['admin', 'user'] as const).map((value) => ({ value, label: SOURCE_LABELS[value] })),
  ];
  const sortOptions = (['newest', 'downloads'] as const).map((value) => ({
    value,
    label: SORT_LABELS[value],
  }));
  const filterLabels = [
    examId ? (examOptions.find((o) => o.value === examId)?.label ?? examId) : null,
    categoryId ? (categoryOptions.find((o) => o.value === categoryId)?.label ?? categoryId) : null,
    type ? KIND_LABELS[type] : null,
    source ? `Added by ${SOURCE_LABELS[source]}` : null,
    uploader ? `Uploader “${uploader}”` : null,
  ].filter((label): label is string => label !== null);

  const startDownload = (resource: ResourceRow) =>
    download.mutate(resource.id, { onError: notifyRequestFailure });

  const rowActions = (resource: ResourceRow): RowAction[] => {
    const base: RowAction[] = [
      {
        key: 'view',
        label: 'View resource',
        icon: Eye,
        onSelect: () => router.push(resourceHref(resource.id)),
      },
      {
        key: 'download',
        label: 'Download',
        icon: Download,
        onSelect: () => startDownload(resource),
      },
    ];
    if (!canManage) return base;
    return resource.status === 'live'
      ? [
          ...base,
          {
            key: 'remove',
            label: 'Remove',
            icon: EyeOff,
            tone: 'danger' as const,
            onSelect: () => setDialog({ kind: 'remove', resource }),
          },
        ]
      : [
          ...base,
          {
            key: 'restore',
            label: 'Restore',
            icon: RotateCcw,
            onSelect: () => setDialog({ kind: 'restore', resource }),
          },
        ];
  };

  const addButton =
    canManage && options.data ? (
      <Button onClick={() => setDialog({ kind: 'add' })}>
        <FilePlus2 aria-hidden className="size-4" />
        Add resource
      </Button>
    ) : null;

  const clearFilters = () => {
    setExamId(null);
    setCategoryId(null);
    setType(null);
    setSource(null);
    setUploaderInput('');
  };

  return (
    <>
      <ResourcesHeader variant={variant} summary={summary.data} action={addButton} />
      <PageContent className="pt-4 md:pt-0">
        <ContentCard className="overflow-hidden shadow-elevation-sm">
          <Toolbar
            className="gap-3 lg:gap-4"
            action={addButton}
            showActionOnPhone={Boolean(list.data && list.data.items.length > 0)}
            tabs={
              <SegmentedTabs
                label="Resource status"
                value={status}
                onChange={setStatus}
                tabs={[
                  { key: 'all', label: 'All', count: counts?.all },
                  { key: 'live', label: 'Live', count: counts?.live },
                  { key: 'reported', label: 'Reported', count: counts?.reported },
                  { key: 'removed', label: 'Removed', count: counts?.removed },
                ]}
              />
            }
          >
            <SearchField
              value={searchInput}
              onChange={setSearchInput}
              placeholder="Title or description"
              label="Search resources"
            />
          </Toolbar>
          <div className="flex flex-wrap items-center gap-2.5 border-t border-line px-5 py-3">
            <SearchField
              value={uploaderInput}
              onChange={setUploaderInput}
              placeholder="Uploader name or email"
              label="Search by uploader"
            />
            <FilterMenu
              label="Exam"
              phoneLabel="Exam"
              options={examOptions}
              value={examId ?? ANY}
              onChange={(next) => setExamId(next || null)}
              width={260}
            />
            <FilterMenu
              label="Category"
              phoneLabel="Category"
              options={categoryOptions}
              value={categoryId ?? ANY}
              onChange={(next) => setCategoryId(next || null)}
              width={240}
            />
            <FilterMenu
              label="File type"
              phoneLabel="Type"
              options={typeOptions}
              value={type ?? ANY}
              onChange={(next) => setType((next || null) as ResourceKind | null)}
            />
            <FilterMenu
              label="Added by"
              phoneLabel="Added by"
              options={sourceOptions}
              value={source ?? ANY}
              onChange={(next) => setSource((next || null) as ResourceSourceFilter | null)}
            />
            <FilterMenu
              label="Sort"
              phoneLabel="Sort"
              options={sortOptions}
              value={sort}
              onChange={(next) => setSort(next === 'downloads' ? 'downloads' : 'newest')}
            />
          </div>

          <div
            key={status}
            className="animate-in ease-ui-out animation-duration-200 slide-in-from-bottom-1"
          >
            <ResourcesTable
              list={list}
              status={status}
              page={page}
              search={search}
              filterLabels={filterLabels}
              onPage={(next) => setPageState({ page: next, key: listKey })}
              onOpen={(resource) => router.push(resourceHref(resource.id))}
              menu={(resource) => (
                <RowMenu itemName={resource.title} actions={rowActions(resource)} />
              )}
              onClearSearch={() => setSearchInput('')}
              onClearFilters={clearFilters}
              addButton={addButton}
            />
          </div>
        </ContentCard>
      </PageContent>

      {dialog?.kind === 'add' && options.data ? (
        <AddResourceDialog
          options={options.data}
          onClose={() => setDialog(null)}
          onAdded={(resource) => {
            setDialog(null);
            router.push(resourceHref(resource.id));
          }}
        />
      ) : null}
      {dialog && dialog.kind !== 'add' ? (
        <RemoveRestoreDialog
          action={dialog.kind}
          resource={dialog.resource}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </>
  );
}

const EMPTY_TABS: Record<Exclude<ResourceFilter, 'all'>, { title: string; description: string }> = {
  live: {
    title: 'No live resources',
    description: 'Resources candidates can see and download show here.',
  },
  removed: {
    title: 'No removed resources',
    description: 'Resources you remove show here until they’re restored.',
  },
  reported: {
    title: 'Nothing is reported',
    description:
      'When a candidate reports a resource, it shows here until every report is resolved.',
  },
};

function ResourcesTable({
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
  addButton,
}: {
  list: ReturnType<typeof useResourceList>;
  status: ResourceFilter;
  page: number;
  search: string;
  filterLabels: ReadonlyArray<string>;
  onPage: (page: number) => void;
  onOpen: (resource: ResourceRow) => void;
  menu: (resource: ResourceRow) => ReactNode;
  onClearSearch: () => void;
  onClearFilters: () => void;
  addButton: ReactNode;
}) {
  if (list.isPending) return <ListSkeleton columns={RESOURCE_COLUMNS} label="Loading resources…" />;
  const data = list.data;

  let empty: ReactNode;
  if (list.isError) {
    empty = (
      <ListError
        title="We couldn’t load the Resource library"
        error={list.error}
        onRetry={() => void list.refetch()}
        isRetrying={list.isFetching}
      />
    );
  } else if (search) {
    empty = (
      <ListState
        icon={SearchX}
        title={`No resources match “${search}”`}
        description="Search looks at each resource’s title and description."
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
        title="No resources match these filters"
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
        icon={FolderOpen}
        tone="brand"
        title="No resources yet"
        description="Resources show here as soon as a candidate or the StudiPod team adds one."
        action={addButton ?? undefined}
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
        label="Resources"
        columns={RESOURCE_COLUMNS}
        rows={rows}
        rowKey={(resource) => resource.id}
        menu={menu}
        onRowClick={onOpen}
        empty={empty}
      />
      {data && rows.length > 0 ? (
        <Pagination
          page={data.page}
          pageCount={Math.max(1, data.totalPages)}
          onChange={onPage}
          summary={[
            resourcesFooter(page, data.pageSize, rows.length, data.total),
            ...(filterLabels.length > 0 ? [filterLabels.join(', ')] : []),
          ].join(' · ')}
          className="max-md:flex-col max-md:items-start"
        />
      ) : null}
    </div>
  );
}
