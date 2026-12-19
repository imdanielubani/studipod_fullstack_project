'use client';

import { CircleDot } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { RowMenu } from '@/features/examination-management/components/shared/controls';
import {
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';

import type { StoryItem, StoryTab } from '../api/contract';
import { useStoryList } from '../api/queries';
import { STORY_STATUS, formatCount, showingLabel, storyKindLine, storyTitle } from '../lib/format';
import { useFeedPermissions } from '../lib/permissions';
import { formatFeedWhen } from '../lib/time';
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
import { storyMenu } from './story-actions';

const TITLE = 'Feed stories';
const DESCRIPTION =
  'Photos and short videos candidates share with their study partners for 24 hours. They show at once; reported ones wait here for a decision.';
const NO_FILTERS = {};

function storyColumns(tab: StoryTab): Column<StoryItem>[] {
  const first: Column<StoryItem> = {
    key: 'story',
    header: 'Story',
    width: 280,
    cell: (item) => (
      <LinkCell
        href={itemHref('stories', item.id)}
        primary={storyTitle(item)}
        secondary={`${item.number} · ${storyKindLine(item)}`}
      />
    ),
  };
  const owner: Column<StoryItem> = {
    key: 'owner',
    header: 'Owner',
    width: 190,
    cell: (item) => <TwoLine primary={item.owner.fullName} secondary={item.owner.exam} />,
    cardCell: (item) => item.owner.fullName,
  };
  if (tab === 'removed') {
    return [
      first,
      owner,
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
    owner,
    {
      key: 'shared',
      header: 'Shared',
      width: 150,
      cell: (item) => formatFeedWhen(item.createdAt),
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
      cell: (item) => <StatusBadge {...STORY_STATUS[item.status]} />,
    },
  ];
}

const EMPTY_TABS: Record<StoryTab, { title: string; description: string }> = {
  all: {
    title: 'No stories right now',
    description:
      'Stories show here as soon as candidates share them, and leave 24 hours later unless reports on them are waiting.',
  },
  reported: {
    title: 'No reported stories',
    description: 'Stories people report show here until an admin decides.',
  },
  removed: {
    title: 'No removed stories',
    description: 'Stories an admin removes show here until they are deleted.',
  },
};

/** Feed › Stories. */
export function StoriesPage() {
  const { canView } = useFeedPermissions();
  if (!canView) {
    return (
      <>
        <PageHeader
          title={TITLE}
          description={DESCRIPTION}
          breadcrumb={[FEED_CRUMB, areaCrumb('stories')]}
        />
        <PageContent className="pt-4 md:pt-0">
          <NoFeedAccess />
        </PageContent>
      </>
    );
  }
  return <StoriesList />;
}

function StoriesList() {
  const router = useRouter();
  const abilities = useFeedPermissions();
  const controls = useListControls<StoryTab>('all', NO_FILTERS);
  const menu = useFeedMenu();
  const list = useStoryList({
    tab: controls.tab,
    search: controls.search,
    page: controls.page,
  });
  const data = list.data;
  const count = (tab: StoryTab) => data?.counts[tab];

  return (
    <>
      <PageHeader
        title={TITLE}
        description={DESCRIPTION}
        breadcrumb={[FEED_CRUMB, areaCrumb('stories')]}
        badge={<OverdueBadge count={data?.stats.overdue ?? 0} />}
        stats={
          data
            ? [
                { label: 'Shared today', value: formatCount(data.stats.today) },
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
          tabsLabel="Story status"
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
          searchPlaceholder="Words, owner or number"
          activeFilters={0}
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
          columns={storyColumns(controls.tab)}
          rowKey={(item) => item.id}
          menu={(item) => (
            <RowMenu
              itemName={item.number}
              actions={menu.rowActions(storyMenu(item, abilities))}
              width={248}
            />
          )}
          onRowClick={(item) => router.push(itemHref('stories', item.id))}
          loadingLabel="Loading stories…"
          errorCopy={{
            title: 'We couldn’t load stories',
            description:
              'Candidates can still share stories. Try again, and if it keeps happening tell the platform team.',
          }}
          emptyArea={{ icon: CircleDot, ...EMPTY_TABS.all }}
          emptyTab={EMPTY_TABS[controls.tab]}
          noResults={(search) => ({
            title: `No stories match “${search}”`,
            description: 'Check the spelling, or search by the owner’s full name or the number.',
          })}
          noun="stories"
          footer={(from, to, total) =>
            showingLabel(
              from,
              to,
              total,
              controls.tab === 'all' ? 'stories' : `${controls.tab} stories`,
            )
          }
        />
      </PageContent>
      {menu.dialog}
    </>
  );
}
