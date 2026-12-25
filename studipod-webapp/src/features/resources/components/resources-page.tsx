'use client';

import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useDeferredValue, useId, useRef, useState, type KeyboardEvent } from 'react';

import { PageIntro } from '@/components/layout/page-intro';
import { Button, buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { ConfirmDialog, type Confirmation } from '@/features/groups/components/confirm-dialog';
import { replaceUrlInPlace } from '@/hooks/use-route-search-params';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';

import type { Resource, ResourceOptions } from '../api';
import {
  useDeleteResource,
  useMyResources,
  useResourceLibrary,
  useResourceOptions,
} from '../hooks/use-resources';
import { AddResourceDialog } from './add-resource-dialog';
import { EditResourceDialog } from './edit-resource-dialog';
import {
  OVERLINE,
  RESOURCE_GRID,
  ResourcesError,
  ResourcesLoading,
  ResourcesStateCard,
  useResourceToasts,
} from './resource-bits';
import { ResourceCard } from './resource-card';
import {
  DEFAULT_FILTERS,
  hasNarrowing,
  isDefaultView,
  ResourceFilters,
  type LibraryFilters,
} from './resource-filters';
import { ResourcePagination } from './resource-pagination';
import { useDownloadFlow } from './use-download-flow';

export const RESOURCES_TABS = ['library', 'mine'] as const;
export type ResourcesTab = (typeof RESOURCES_TABS)[number];

export function parseResourcesTab(value: string | undefined): ResourcesTab {
  return value === 'mine' ? 'mine' : 'library';
}

const referenceOf = (error: unknown) =>
  isApiError(error) ? error.requestId?.slice(0, 8).toUpperCase() : undefined;

/**
 * Resources: the library every candidate shares (search, filters with My exams selected,
 * sort, pages) and My uploads (edit and delete), with Add resource. The tab lives in the
 * address (`/resources?tab=mine`).
 */
export function ResourcesPage({
  initialTab,
  navigate,
}: {
  initialTab: ResourcesTab;
  /** For tests: where Download sends the browser. */
  navigate?: (url: string) => void;
}) {
  const t = useTranslations('Resources');
  const baseId = useId();
  const options = useResourceOptions();
  const download = useDownloadFlow(navigate);
  const [tab, setTab] = useState<ResourcesTab>(initialTab);
  const [isAdding, setIsAdding] = useState(false);

  usePhonePageHeader({ title: t('title'), backHref: SHELL_ROUTES.home, hasTabBar: true });

  const idFor = (value: ResourcesTab) => ({
    tab: `${baseId}-tab-${value}`,
    panel: `${baseId}-panel-${value}`,
  });
  const changeTab = (next: ResourcesTab) => {
    setTab(next);
    replaceUrlInPlace(`${SHELL_ROUTES.resources}${next === 'mine' ? '?tab=mine' : ''}`);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next = tab === 'library' ? 'mine' : 'library';
    changeTab(next);
    requestAnimationFrame(() => document.getElementById(idFor(next).tab)?.focus());
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4 pb-24 md:gap-6 md:pb-0">
      <PageIntro
        title={t('title')}
        description={t('subtitle')}
        icon="folder"
        actions={
          <Button size="md" onClick={() => setIsAdding(true)}>
            <ShellIcon name="plus" size={18} />
            {t('addButton')}
          </Button>
        }
      />
      <div
        role="tablist"
        aria-label={t('tabsLabel')}
        onKeyDown={onKeyDown}
        className="flex shrink-0 gap-1 rounded-xl bg-subtle p-1 md:gap-6 md:rounded-none md:border-b md:border-line md:bg-transparent md:p-0"
      >
        {RESOURCES_TABS.map((value) => {
          const isSelected = value === tab;
          return (
            <button
              key={value}
              id={idFor(value).tab}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={idFor(value).panel}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => changeTab(value)}
              className={cn(
                'relative flex h-11 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-lg px-2 text-body-md font-medium whitespace-nowrap md:flex-none md:rounded-none md:px-0',
                'transition-[color,background-color,box-shadow] duration-200 ease-out focus-visible:shadow-focus focus-visible:outline-none',
                isSelected
                  ? 'bg-surface text-fg shadow-elevation-xs md:bg-transparent md:text-link md:shadow-none'
                  : 'text-fg-secondary hover:text-fg',
              )}
            >
              {t(`tabs.${value}`)}
              {isSelected ? (
                <span
                  aria-hidden
                  className="absolute inset-x-0 -bottom-px hidden h-0.5 bg-action-primary md:block"
                />
              ) : null}
            </button>
          );
        })}
      </div>
      <div
        key={tab}
        role="tabpanel"
        id={idFor(tab).panel}
        aria-labelledby={idFor(tab).tab}
        className="flex min-w-0 flex-1 animate-enter flex-col gap-4"
      >
        {tab === 'library' ? (
          <LibraryPanel
            options={options.data}
            download={download}
            onAdd={() => setIsAdding(true)}
          />
        ) : (
          <MyUploadsPanel download={download} onAdd={() => setIsAdding(true)} />
        )}
      </div>

      {/* Phones: the extended button floats above the tab bar. */}
      <Button
        size="md"
        onClick={() => setIsAdding(true)}
        className="fixed right-4 bottom-[calc(81px+env(safe-area-inset-bottom))] z-20 h-12 animate-pop rounded-full px-5 shadow-elevation-md md:hidden"
      >
        <ShellIcon name="plus" size={20} />
        {t('addButton')}
      </Button>

      <AddResourceDialog
        open={isAdding}
        options={options.data}
        onClose={() => setIsAdding(false)}
        onAdded={() => {
          setIsAdding(false);
          changeTab('mine');
        }}
      />
    </div>
  );
}

/** How many My exams picks sit above the library. */
const RECOMMENDED_COUNT = 3;

type DownloadFlow = ReturnType<typeof useDownloadFlow>;

function LibraryPanel({
  options,
  download,
  onAdd,
}: {
  options: ResourceOptions | undefined;
  download: DownloadFlow;
  onAdd: () => void;
}) {
  const t = useTranslations('Resources.states');
  const pageT = useTranslations('Resources');
  const topRef = useRef<HTMLDivElement>(null);
  const [filters, setFilters] = useState<LibraryFilters>(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const search = useDeferredValue(filters.search);
  const hasNoExams = filters.myExams && options !== undefined && options.myExamIds.length === 0;
  const canRecommend = page === 1 && isDefaultView(filters) && (options?.myExamIds.length ?? 0) > 0;
  const picksQuery = useResourceLibrary(
    { myExams: true, sort: 'downloads', page: 1, pageSize: RECOMMENDED_COUNT },
    { enabled: canRecommend },
  );
  const picks = canRecommend ? (picksQuery.data?.items.slice(0, RECOMMENDED_COUNT) ?? []) : [];
  const library = useResourceLibrary({
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(filters.examId ? { examId: filters.examId } : {}),
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.source ? { source: filters.source } : {}),
    ...(filters.myExams ? { myExams: true } : {}),
    sort: filters.sort,
    page,
  });

  const change = (next: Partial<LibraryFilters>) => {
    setFilters((current) => ({ ...current, ...next }));
    setPage(1);
  };

  const body = (() => {
    if (hasNoExams) {
      return (
        <ResourcesStateCard icon="book" title={t('noExamsTitle')} body={t('noExamsBody')}>
          <Link
            href={SHELL_ROUTES.myExams}
            className={cn(buttonVariants({ size: 'md' }), 'h-12 md:h-10')}
          >
            {t('noExamsAction')}
          </Link>
          <Button
            variant="secondary"
            size="md"
            onClick={() => change({ myExams: false })}
            className="h-12 md:h-10"
          >
            {t('showAll')}
          </Button>
        </ResourcesStateCard>
      );
    }
    if (library.isError) {
      return (
        <ResourcesError
          onRetry={() => void library.refetch()}
          isRetrying={library.isFetching}
          reference={referenceOf(library.error)}
        />
      );
    }
    if (!library.data) return <ResourcesLoading />;
    if (library.data.items.length === 0) {
      const isNarrowed = hasNarrowing(filters) || filters.myExams;
      return isNarrowed ? (
        <ResourcesStateCard icon="search" title={t('noResultsTitle')} body={t('noResultsBody')}>
          <Button
            variant="secondary"
            size="md"
            onClick={() => change({ ...DEFAULT_FILTERS, myExams: false })}
            className="h-12 md:h-10"
          >
            {t('showAll')}
          </Button>
        </ResourcesStateCard>
      ) : (
        <ResourcesStateCard icon="folder" title={t('emptyTitle')} body={t('emptyBody')}>
          <Button size="md" onClick={onAdd} className="h-12 md:h-10">
            <ShellIcon name="plus" size={18} />
            {pageT('addButton')}
          </Button>
        </ResourcesStateCard>
      );
    }
    // The picks show above, so the grid leaves them out (the page count still includes them).
    const pickIds = new Set(picks.map((resource) => resource.id));
    const gridItems = library.data.items.filter((resource) => !pickIds.has(resource.id));
    return (
      <>
        {picks.length > 0 ? (
          <Recommended
            items={picks}
            options={options}
            download={download}
            hasMore={gridItems.length > 0}
          />
        ) : null}
        {gridItems.length > 0 ? (
          <ul
            aria-label={pageT('listLabel')}
            aria-busy={library.isPlaceholderData || undefined}
            className={RESOURCE_GRID}
          >
            {gridItems.map((resource) => (
              <li key={resource.id} className="flex min-w-0">
                <ResourceCard
                  resource={resource}
                  isDownloading={download.pendingId === resource.id}
                  onDownload={download.start}
                />
              </li>
            ))}
          </ul>
        ) : null}
        <ResourcePagination
          page={library.data.page}
          pages={library.data.totalPages}
          total={library.data.total}
          onChange={(next) => {
            setPage(next);
            // Back to the filters, so the new page starts at its first card.
            topRef.current?.scrollIntoView?.({ block: 'start' });
          }}
        />
      </>
    );
  })();

  return (
    <>
      <div ref={topRef} className="scroll-mt-24">
        <ResourceFilters filters={filters} options={options} onChange={change} />
      </div>
      {body}
    </>
  );
}

/**
 * Up to three of the most downloaded resources for the candidate's exams, with the exams
 * named, then an "All resources" label when the library below has more to show.
 */
function Recommended({
  items,
  options,
  download,
  hasMore,
}: {
  items: Resource[];
  options: ResourceOptions | undefined;
  download: DownloadFlow;
  hasMore: boolean;
}) {
  const t = useTranslations('Resources');
  const format = useFormatter();
  const headingId = useId();
  const myExamIds = options?.myExamIds ?? [];
  const examNames = myExamIds.flatMap((id) => {
    const exam = options?.exams.find((item) => item.id === id);
    return exam ? [exam.name] : [];
  });
  return (
    <>
      <section
        aria-labelledby={headingId}
        className="flex animate-enter flex-col gap-3 rounded-2xl bg-brand-soft p-4 md:gap-4 md:p-5"
      >
        <div className="flex flex-col gap-2 md:gap-3">
          <h2 id={headingId} className="flex items-center gap-2 text-body-lg font-semibold text-fg">
            <ShellIcon name="bookmark" size={18} className="text-icon-brand" />
            {t('recommended.title')}
          </h2>
          {examNames.length > 0 ? (
            <p className="text-body-sm text-fg-secondary">
              {t('recommended.reason', {
                exams: format.list(examNames, { type: 'conjunction' }),
              })}
            </p>
          ) : null}
        </div>
        <ul aria-label={t('recommended.listLabel')} className={RESOURCE_GRID}>
          {items.map((resource) => (
            <li key={resource.id} className="flex min-w-0">
              <ResourceCard
                resource={resource}
                isDownloading={download.pendingId === resource.id}
                onDownload={download.start}
              />
            </li>
          ))}
        </ul>
      </section>
      {hasMore ? <h2 className={cn(OVERLINE, 'pt-1')}>{t('allResources')}</h2> : null}
    </>
  );
}

function MyUploadsPanel({ download, onAdd }: { download: DownloadFlow; onAdd: () => void }) {
  const t = useTranslations('Resources');
  const toasts = useResourceToasts();
  const [page, setPage] = useState(1);
  const mine = useMyResources(page);
  const remove = useDeleteResource();
  const [editing, setEditing] = useState<Resource | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const askDelete = (resource: Resource) =>
    setConfirmation({
      title: t('confirmDelete.title'),
      body: t('confirmDelete.body', { title: resource.title }),
      action: t('confirmDelete.action'),
      isDanger: true,
      icon: 'trash',
      onConfirm: () =>
        remove.mutate(resource.id, {
          onSuccess: () => {
            setConfirmation(null);
            toasts.success(
              'deleted',
              t('toasts.deletedTitle'),
              t('toasts.deletedBody', { title: resource.title }),
            );
          },
          onError: (error) => {
            setConfirmation(null);
            toasts.failed('deleted', error);
          },
        }),
    });

  if (mine.isError) {
    return (
      <ResourcesError
        onRetry={() => void mine.refetch()}
        isRetrying={mine.isFetching}
        reference={referenceOf(mine.error)}
      />
    );
  }
  if (!mine.data) return <ResourcesLoading count={3} />;
  if (mine.data.items.length === 0) {
    return (
      <ResourcesStateCard
        icon="folder"
        title={t('states.mineEmptyTitle')}
        body={t('states.mineEmptyBody')}
      >
        <Button size="md" onClick={onAdd} className="h-12 md:h-10">
          <ShellIcon name="plus" size={18} />
          {t('addButton')}
        </Button>
      </ResourcesStateCard>
    );
  }
  return (
    <>
      <ul aria-label={t('tabs.mine')} className={RESOURCE_GRID}>
        {mine.data.items.map((resource) => (
          <li key={resource.id} className="flex min-w-0">
            <ResourceCard
              resource={resource}
              isDownloading={download.pendingId === resource.id}
              onDownload={download.start}
              actions={
                <>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => setEditing(resource)}
                    aria-label={`${t('detail.edit')} ${resource.title}`}
                    className="h-11 md:h-9"
                  >
                    <ShellIcon name="pencil" size={16} />
                    {t('detail.edit')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => askDelete(resource)}
                    aria-label={`${t('detail.delete')} ${resource.title}`}
                    className="h-11 text-danger-fg md:h-9"
                  >
                    <ShellIcon name="trash" size={16} />
                    {t('detail.delete')}
                  </Button>
                </>
              }
            />
          </li>
        ))}
      </ul>
      <ResourcePagination
        page={mine.data.page}
        pages={mine.data.totalPages}
        total={mine.data.total}
        onChange={setPage}
      />
      <EditResourceDialog resource={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        confirmation={confirmation}
        isBusy={remove.isPending}
        onCancel={() => setConfirmation(null)}
      />
    </>
  );
}
