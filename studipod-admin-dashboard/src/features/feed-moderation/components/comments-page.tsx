'use client';

import { MessageSquare } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { RowMenu } from '@/features/examination-management/components/shared/controls';
import {
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';

import type { CommentItem, CommentQuery, CommentTab, PostedRange } from '../api/contract';
import { useCommentList } from '../api/queries';
import {
  COMMENT_STATUS,
  POSTED_OPTIONS,
  formatCount,
  onLine,
  quoted,
  showingLabel,
} from '../lib/format';
import { useFeedPermissions } from '../lib/permissions';
import { formatFeedWhen } from '../lib/time';
import { commentMenu } from './feed-actions';
import { FeedFiltersDialog } from './feed-dialogs';
import { FeedList } from './feed-list';
import { LinkCell, useFeedMenu, useListControls } from './feed-menu';
import {
  FEED_CRUMB,
  NoFeedAccess,
  OverdueBadge,
  ReportsBadge,
  StatusBadge,
  areaCrumb,
  itemHref,
} from './feed-ui';

const DEFAULT_FILTERS = { where: 'all', posted: 'any' };
const TITLE = 'Feed comments';
const DESCRIPTION = 'Comments on posts and reels. Reported comments wait here for a decision.';

const WHERE_OPTIONS = [
  { value: 'all', label: 'Posts and reels' },
  { value: 'post', label: 'Posts' },
  { value: 'reel', label: 'Reels' },
];

function commentColumns(tab: CommentTab): Column<CommentItem>[] {
  const first: Column<CommentItem> = {
    key: 'comment',
    header: 'Comment',
    width: 280,
    cell: (item) => (
      <LinkCell
        href={itemHref('comments', item.id)}
        primary={quoted(item.text)}
        secondary={onLine(item)}
      />
    ),
  };
  const author: Column<CommentItem> = {
    key: 'author',
    header: 'Author',
    width: 190,
    cell: (item) => <TwoLine primary={item.author.fullName} secondary={item.author.exam} />,
    cardCell: (item) => item.author.fullName,
  };
  if (tab === 'removed') {
    return [
      first,
      author,
      { key: 'by', header: 'Removed by', width: 150, cell: (item) => item.moderation?.by ?? '' },
      {
        key: 'when',
        header: 'Removed',
        width: 160,
        cell: (item) => (item.moderation ? formatFeedWhen(item.moderation.at) : ''),
        hideOnPhone: true,
      },
      { key: 'reason', header: 'Reason', cell: (item) => item.moderation?.reason ?? '' },
    ];
  }
  return [
    first,
    author,
    {
      key: 'where',
      header: 'Where',
      width: 110,
      cell: (item) => (item.onKind === 'post' ? 'Post' : 'Reel'),
    },
    {
      key: 'posted',
      header: 'Posted',
      width: 150,
      cell: (item) => formatFeedWhen(item.postedAt),
      hideOnPhone: true,
    },
    {
      key: 'reports',
      header: 'Reports',
      width: 120,
      cell: (item) => <ReportsBadge count={item.reports} />,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (item) => <StatusBadge {...COMMENT_STATUS[item.status]} />,
    },
  ];
}

const EMPTY_TABS: Record<CommentTab, { title: string; description: string }> = {
  all: {
    title: 'No comments yet',
    description: 'Comments show here as soon as candidates add them to posts and reels.',
  },
  reported: {
    title: 'No reported comments',
    description: 'Comments people report show here until an admin decides.',
  },
  removed: {
    title: 'No removed comments',
    description: 'Comments an admin removes show here, so they can be restored.',
  },
};

/** Feed › Comments. */
export function CommentsPage() {
  const { canView } = useFeedPermissions();
  if (!canView) {
    return (
      <>
        <PageHeader
          title={TITLE}
          description={DESCRIPTION}
          breadcrumb={[FEED_CRUMB, areaCrumb('comments')]}
        />
        <PageContent className="pt-4 md:pt-0">
          <NoFeedAccess />
        </PageContent>
      </>
    );
  }
  return <CommentsList />;
}

function CommentsList() {
  const router = useRouter();
  const abilities = useFeedPermissions();
  const controls = useListControls<CommentTab>('all', DEFAULT_FILTERS);
  const menu = useFeedMenu();
  const list = useCommentList({
    tab: controls.tab,
    where: (controls.filters.where ?? 'all') as CommentQuery['where'],
    posted: (controls.filters.posted ?? 'any') as PostedRange,
    search: controls.search,
    page: controls.page,
  });
  const data = list.data;
  const count = (tab: CommentTab) => data?.counts[tab];

  return (
    <>
      <PageHeader
        title={TITLE}
        description={DESCRIPTION}
        breadcrumb={[FEED_CRUMB, areaCrumb('comments')]}
        badge={<OverdueBadge count={data?.stats.overdue ?? 0} />}
        stats={
          data
            ? [
                { label: 'Comments this week', value: formatCount(data.stats.thisWeek) },
                { label: 'Reported', value: formatCount(data.stats.reported) },
                { label: 'Removed', value: formatCount(data.stats.removed) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent className="pt-4 md:pt-0">
        <FeedList
          label={TITLE}
          tabsLabel="Comment status"
          tabs={[
            { key: 'all', label: 'All', count: count('all') },
            { key: 'reported', label: 'Reported', count: count('reported') },
            { key: 'removed', label: 'Removed', count: count('removed') },
          ]}
          tab={controls.tab}
          onTab={controls.setTab}
          searchInput={controls.searchInput}
          onSearchInput={controls.setSearchInput}
          search={controls.search}
          searchPlaceholder="Comment or author"
          activeFilters={controls.activeFilters}
          onOpenFilters={() => controls.setIsFiltering(true)}
          onClearFilters={controls.clearFilters}
          isPending={list.isPending}
          isError={list.isError && !data}
          isRetrying={list.isFetching}
          onRetry={() => void list.refetch()}
          totalInArea={data?.totalInArea ?? 0}
          rows={data?.items ?? []}
          total={data?.total ?? 0}
          page={controls.page}
          onPage={controls.setPage}
          columns={commentColumns(controls.tab)}
          rowKey={(item) => item.id}
          menu={(item) => (
            <RowMenu
              itemName={item.number}
              actions={menu.rowActions(commentMenu(item, abilities))}
              width={248}
            />
          )}
          onRowClick={(item) => router.push(itemHref('comments', item.id))}
          loadingLabel="Loading comments…"
          errorCopy={{
            title: 'We couldn’t load comments',
            description:
              'Candidates can still comment. Try again, and if it keeps happening tell the platform team.',
          }}
          emptyArea={{ icon: MessageSquare, ...EMPTY_TABS.all }}
          emptyTab={EMPTY_TABS[controls.tab]}
          noResults={(search) => ({
            title: `No comments match “${search}”`,
            description: 'Check the spelling, or search by the author’s full name.',
          })}
          noun="comments"
          footer={(from, to, total) =>
            showingLabel(
              from,
              to,
              total,
              controls.tab === 'all' ? 'comments' : `${controls.tab} comments`,
            )
          }
        />
      </PageContent>
      {controls.isFiltering ? (
        <FeedFiltersDialog
          title="Filter comments"
          description="Show only the comments you want to check."
          fields={[
            {
              key: 'where',
              label: 'Where',
              value: controls.filters.where ?? 'all',
              options: WHERE_OPTIONS,
            },
            {
              key: 'posted',
              label: 'Posted',
              value: controls.filters.posted ?? 'any',
              options: POSTED_OPTIONS,
            },
          ]}
          defaults={DEFAULT_FILTERS}
          onApply={controls.setFilters}
          onClose={() => controls.setIsFiltering(false)}
        />
      ) : null}
      {menu.dialog}
    </>
  );
}
