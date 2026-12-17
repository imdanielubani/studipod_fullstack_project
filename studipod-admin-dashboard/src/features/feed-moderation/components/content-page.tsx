'use client';

import { Film, Newspaper } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import {
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';
import { RowMenu } from '@/features/examination-management/components/shared/controls';

import type { ContentItem, ContentKind } from '../api/contract';
import { useFeed } from '../api/queries';
import {
  CONTENT_STATUS,
  POSTED_OPTIONS,
  contentKindLine,
  formatCount,
  inRange,
  isOverdue,
  matches,
  quoted,
  showingLabel,
  type PostedRange,
} from '../lib/format';
import { useFeedPermissions } from '../lib/permissions';
import { formatFeedWhen, isWithinDays } from '../lib/time';
import { contentMenu } from './feed-actions';
import { FeedFiltersDialog } from './feed-dialogs';
import { FeedList } from './feed-list';
import { LinkCell, examOptions, useFeedMenu, useListControls } from './feed-menu';
import {
  FEED_CRUMB,
  NoFeedAccess,
  OverdueBadge,
  ReportsBadge,
  StatusBadge,
  areaCrumb,
  itemHref,
} from './feed-ui';

type ContentTab = 'all' | 'reported' | 'held' | 'hidden' | 'removed';

const DEFAULT_FILTERS = { sharedWith: 'all', posted: 'any' };

const COPY = {
  post: {
    area: 'posts',
    title: 'Feed posts',
    description: 'Every post shared in the candidate feed. Every action is recorded with a reason.',
    search: 'Post text or author',
    icon: Newspaper,
  },
  reel: {
    area: 'reels',
    title: 'Feed reels',
    description:
      'Every reel shared in the candidate feed and partner reels. Every action is recorded with a reason.',
    search: 'Reel caption or author',
    icon: Film,
  },
} as const;

const TAB_FILTERS: Record<ContentTab, (item: ContentItem) => boolean> = {
  all: () => true,
  reported: (item) => item.reports > 0,
  held: (item) => item.status === 'held',
  hidden: (item) => item.status === 'hidden',
  removed: (item) => item.status === 'removed',
};

function contentColumns(kind: ContentKind, tab: ContentTab): Column<ContentItem>[] {
  const Noun = kind === 'post' ? 'Post' : 'Reel';
  const area = kind === 'post' ? 'posts' : 'reels';
  const first: Column<ContentItem> = {
    key: 'content',
    header: Noun,
    width: 270,
    cell: (item) => (
      <LinkCell
        href={itemHref(area, item.id)}
        primary={quoted(item.text)}
        secondary={contentKindLine(item)}
      />
    ),
  };
  const author: Column<ContentItem> = {
    key: 'author',
    header: 'Author',
    width: 190,
    cell: (item) => <TwoLine primary={item.author.fullName} secondary={item.author.exam} />,
    cardCell: (item) => item.author.fullName,
  };
  if (tab === 'hidden' || tab === 'removed') {
    const verb = tab === 'hidden' ? 'Hidden' : 'Removed';
    return [
      first,
      author,
      {
        key: 'by',
        header: `${verb} by`,
        width: 150,
        cell: (item) => item.moderation?.by ?? 'StudiPod',
      },
      {
        key: 'when',
        header: verb,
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
    { key: 'shared', header: 'Shared with', width: 150, cell: (item) => item.sharedWith },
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
      cell: (item) => <StatusBadge {...CONTENT_STATUS[item.status]} />,
    },
  ];
}

/** Feed › Posts and Feed › Reels. */
export function ContentPage({ kind }: { kind: ContentKind }) {
  const { canView } = useFeedPermissions();
  const copy = COPY[kind];
  if (!canView) {
    return (
      <>
        <PageHeader
          title={copy.title}
          description={copy.description}
          breadcrumb={[FEED_CRUMB, areaCrumb(copy.area)]}
        />
        <PageContent className="pt-4 md:pt-0">
          <NoFeedAccess />
        </PageContent>
      </>
    );
  }
  return <ContentList kind={kind} />;
}

function ContentList({ kind }: { kind: ContentKind }) {
  const router = useRouter();
  const abilities = useFeedPermissions();
  const copy = COPY[kind];
  const noun = kind;
  const feed = useFeed();
  const controls = useListControls<ContentTab>('all', DEFAULT_FILTERS);
  const menu = useFeedMenu();

  const items = (feed.data?.content ?? []).filter((item) => item.kind === kind);
  const filtered = items.filter(
    (item) =>
      (controls.filters.sharedWith === 'all' || item.sharedWith === controls.filters.sharedWith) &&
      inRange(item.postedAt, controls.filters.posted as PostedRange) &&
      matches(controls.search, item.text, item.author.fullName, item.number),
  );
  const rows = filtered.filter(TAB_FILTERS[controls.tab]);
  const count = (tab: ContentTab) =>
    feed.data ? filtered.filter(TAB_FILTERS[tab]).length : undefined;
  const reported = items.filter(TAB_FILTERS.reported).length;
  const held = items.filter((item) => item.status === 'held').length;

  const footerNoun: Record<ContentTab, string> = {
    all: `${noun}s`,
    reported: `reported ${noun}s`,
    held: `${noun}s waiting`,
    hidden: `hidden ${noun}s`,
    removed: `removed ${noun}s`,
  };

  return (
    <>
      <PageHeader
        title={copy.title}
        description={copy.description}
        breadcrumb={[FEED_CRUMB, areaCrumb(copy.area)]}
        badge={<OverdueBadge count={items.filter((item) => isOverdue(item)).length} />}
        stats={
          feed.data
            ? [
                {
                  label: `${kind === 'post' ? 'Posts' : 'Reels'} this week`,
                  value: formatCount(items.filter((item) => isWithinDays(item.postedAt, 7)).length),
                },
                { label: 'Reported', value: formatCount(reported) },
                { label: 'Held for review', value: formatCount(held) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent className="pt-4 md:pt-0">
        <FeedList
          label={copy.title}
          tabsLabel={`${kind === 'post' ? 'Post' : 'Reel'} status`}
          tabs={[
            { key: 'all', label: 'All', count: count('all') },
            { key: 'reported', label: 'Reported', count: count('reported') },
            { key: 'held', label: 'Held for review', compactLabel: 'Held', count: count('held') },
            { key: 'hidden', label: 'Hidden', count: count('hidden') },
            { key: 'removed', label: 'Removed', count: count('removed') },
          ]}
          tab={controls.tab}
          onTab={controls.setTab}
          searchInput={controls.searchInput}
          onSearchInput={controls.setSearchInput}
          search={controls.search}
          searchPlaceholder={copy.search}
          activeFilters={controls.activeFilters}
          onOpenFilters={() => controls.setIsFiltering(true)}
          onClearFilters={controls.clearFilters}
          isPending={feed.isPending}
          isError={feed.isError}
          isRetrying={feed.isFetching}
          onRetry={() => void feed.refetch()}
          totalInArea={items.length}
          rows={rows}
          columns={contentColumns(kind, controls.tab)}
          rowKey={(item) => item.id}
          menu={(item) => (
            <RowMenu
              itemName={item.number}
              actions={menu.rowActions(contentMenu(item, abilities))}
              width={248}
            />
          )}
          onRowClick={(item) => router.push(itemHref(copy.area, item.id))}
          loadingLabel={`Loading ${noun}s…`}
          errorCopy={{
            title: kind === 'post' ? 'We couldn’t load the feed' : 'We couldn’t load reels',
            description:
              'Candidates can still post. Try again, and if it keeps happening tell the platform team.',
          }}
          emptyArea={{
            icon: copy.icon,
            title: `No ${noun}s yet`,
            description: `${kind === 'post' ? 'Posts' : 'Reels'} show here as soon as candidates share them.`,
          }}
          emptyTab={EMPTY_TABS(noun)[controls.tab]}
          noResults={(search) => ({
            title: `No ${noun}s match “${search}”`,
            description: 'Check the spelling, or search by the author’s full name.',
          })}
          noun={`${noun}s`}
          footer={(from, to, total) =>
            controls.tab === 'held'
              ? `${showingLabel(from, to, total, footerNoun.held)} · first ${noun}s from new accounts wait for an admin`
              : showingLabel(from, to, total, footerNoun[controls.tab])
          }
        />
      </PageContent>
      {controls.isFiltering ? (
        <FeedFiltersDialog
          title={`Filter ${noun}s`}
          description={`Show only the ${noun}s you want to check.`}
          fields={[
            {
              key: 'sharedWith',
              label: 'Shared with',
              value: controls.filters.sharedWith ?? 'all',
              options: examOptions(items.map((item) => item.sharedWith)),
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

const EMPTY_TABS = (noun: string): Record<ContentTab, { title: string; description: string }> => ({
  all: {
    title: `No ${noun}s yet`,
    description: `${capitalise(noun)}s show here as soon as candidates share them.`,
  },
  reported: {
    title: `No reported ${noun}s`,
    description: `${capitalise(noun)}s people report show here until an admin decides.`,
  },
  held: {
    title: `No ${noun}s waiting`,
    description: `First ${noun}s from new accounts show here until an admin approves them.`,
  },
  hidden: {
    title: `No hidden ${noun}s`,
    description: `${capitalise(noun)}s an admin hides show here until they’re unhidden.`,
  },
  removed: {
    title: `No removed ${noun}s`,
    description: `${capitalise(noun)}s an admin removes show here, so they can be restored.`,
  },
});

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
