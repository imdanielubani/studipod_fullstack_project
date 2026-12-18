'use client';

import { SearchX, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

import { ContentCard } from '@/components/shared/content-state';
import { EmptyState, FULL_STATE_HEIGHT } from '@/components/shared/empty-state';
import { Button } from '@/components/ui/button';
import { Toolbar } from '@/features/examination-management/components/shared/catalogue-page';
import {
  SearchField,
  SegmentedTabs,
  type TabItem,
} from '@/features/examination-management/components/shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
  type Column,
} from '@/features/examination-management/components/shared/data-list';
import { cn } from '@/lib/utils';

import { FEED_PAGE_SIZE } from '../api/contract';
import { FeedLoadError } from './feed-ui';

const STATE_BOX = cn('flex items-center justify-center px-5 pt-16 pb-20', FULL_STATE_HEIGHT);
const ENTER = 'animate-in slide-in-from-bottom-1 animation-duration-200 ease-ui-out';

type StateCopy = { title: string; description: string };

function ListMessage({
  icon,
  tone = 'neutral',
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  tone?: 'brand' | 'neutral';
  title: ReactNode;
  description: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={icon}
        tone={tone}
        title={title}
        description={description}
        actions={action}
        className={ENTER}
      />
    </div>
  );
}

export type FeedListProps<T, K extends string> = {
  /** Name of the table for screen readers ("Feed posts"). */
  label: string;
  tabsLabel: string;
  tabs: ReadonlyArray<TabItem<K>>;
  tab: K;
  onTab: (tab: K) => void;
  searchInput: string;
  onSearchInput: (value: string) => void;
  /** The search in use (after the typing pause). */
  search: string;
  searchPlaceholder: string;
  activeFilters: number;
  /** Lists without filters leave this out: no Filters button. */
  onOpenFilters?: () => void;
  onClearFilters: () => void;
  isPending: boolean;
  isError: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  /** Everything in the area, before the tab, search and filters (for the empty states). */
  totalInArea: number;
  /** The rows of this page, from the server. */
  rows: ReadonlyArray<T>;
  /** Rows in the tab, with the search and filters. */
  total: number;
  page: number;
  onPage: (page: number) => void;
  columns: ReadonlyArray<Column<T>>;
  rowKey: (row: T) => string;
  menu?: (row: T) => ReactNode;
  onRowClick?: (row: T) => void;
  loadingLabel: string;
  errorCopy: StateCopy;
  emptyArea: StateCopy & { icon: LucideIcon };
  emptyTab: StateCopy;
  noResults: (search: string) => StateCopy;
  /** Lowercase plural for no filter results ("posts"). */
  noun: string;
  /** "Showing 1–8 of 31 posts". */
  footer: (from: number, to: number, total: number) => string;
};

/** A Feed list card: tabs, search and Filters, then the table, its states and pages. */
export function FeedList<T, K extends string>(props: FeedListProps<T, K>) {
  const { page, total, onPage, isPending } = props;
  const pageCount = Math.max(1, Math.ceil(total / FEED_PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * FEED_PAGE_SIZE + 1;
  const to = Math.min(page * FEED_PAGE_SIZE, total);
  // A change can empty the last page: go back to the last one with rows.
  useEffect(() => {
    if (!isPending && total > 0 && page > pageCount) onPage(pageCount);
  }, [isPending, total, page, pageCount, onPage]);
  return (
    <ContentCard className="overflow-hidden shadow-elevation-sm">
      <Toolbar
        className="gap-3 lg:gap-4"
        tabs={
          <SegmentedTabs
            label={props.tabsLabel}
            value={props.tab}
            onChange={props.onTab}
            tabs={props.tabs}
          />
        }
      >
        <SearchField
          value={props.searchInput}
          onChange={props.onSearchInput}
          placeholder={props.searchPlaceholder}
          label={`Search ${props.label.toLowerCase()}`}
        />
        {props.onOpenFilters ? (
          <Button variant="secondary" onClick={props.onOpenFilters} className="shrink-0">
            <SlidersHorizontal aria-hidden className="size-4" />
            {props.activeFilters > 0 ? `Filters · ${props.activeFilters}` : 'Filters'}
          </Button>
        ) : null}
      </Toolbar>
      <div
        key={props.tab}
        className="animate-in ease-ui-out animation-duration-200 slide-in-from-bottom-1"
      >
        {props.isPending ? (
          <ListSkeleton columns={props.columns} label={props.loadingLabel} />
        ) : (
          <>
            <DataList
              label={props.label}
              columns={props.columns}
              rows={props.isError ? [] : props.rows}
              rowKey={props.rowKey}
              menu={props.menu}
              onRowClick={props.onRowClick}
              empty={<EmptyBody {...props} />}
            />
            {!props.isError && props.rows.length > 0 ? (
              <Pagination
                page={page}
                pageCount={pageCount}
                onChange={onPage}
                summary={props.footer(from, to, total)}
                className="max-md:flex-col max-md:items-start"
              />
            ) : null}
          </>
        )}
      </div>
    </ContentCard>
  );
}

function EmptyBody<T, K extends string>(props: FeedListProps<T, K>) {
  if (props.isError) {
    return (
      <FeedLoadError {...props.errorCopy} onRetry={props.onRetry} isRetrying={props.isRetrying} />
    );
  }
  if (props.search) {
    return (
      <ListMessage
        icon={SearchX}
        {...props.noResults(props.search)}
        action={
          <Button variant="secondary" onClick={() => props.onSearchInput('')}>
            Clear search
          </Button>
        }
      />
    );
  }
  if (props.activeFilters > 0) {
    return (
      <ListMessage
        icon={SearchX}
        title={`No ${props.noun} match these filters`}
        description="Change or clear the filters to see more."
        action={
          <Button variant="secondary" onClick={props.onClearFilters}>
            Clear filters
          </Button>
        }
      />
    );
  }
  if (props.totalInArea > 0) return <ListMessage icon={SearchX} {...props.emptyTab} />;
  return <ListMessage {...props.emptyArea} />;
}
