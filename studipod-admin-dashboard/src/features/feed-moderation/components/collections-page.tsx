'use client';

import { Library } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { RowMenu } from '@/features/examination-management/components/shared/controls';
import {
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';

import type { CollectionItem, CollectionTab } from '../api/contract';
import { useCollectionList } from '../api/queries';
import { COLLECTION_STATUS, formatCount, plural, showingLabel } from '../lib/format';
import { useFeedPermissions } from '../lib/permissions';
import { formatFeedWhen } from '../lib/time';
import { collectionMenu } from './collection-actions';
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

const TITLE = 'Feed collections';
const DESCRIPTION =
  'Named sets of posts and reels on candidate profiles. They show at once; reported ones wait here for a decision.';
const NO_FILTERS = {};

function collectionColumns(tab: CollectionTab): Column<CollectionItem>[] {
  const first: Column<CollectionItem> = {
    key: 'collection',
    header: 'Collection',
    width: 280,
    cell: (item) => (
      <LinkCell
        href={itemHref('collections', item.id)}
        primary={item.title}
        secondary={`${item.number} · ${plural(item.postCount, 'post')}`}
      />
    ),
  };
  const owner: Column<CollectionItem> = {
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
      key: 'made',
      header: 'Made',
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
      cell: (item) => <StatusBadge {...COLLECTION_STATUS[item.status]} />,
    },
  ];
}

const EMPTY_TABS: Record<CollectionTab, { title: string; description: string }> = {
  all: {
    title: 'No collections yet',
    description: 'Collections show here as soon as candidates make them on their profiles.',
  },
  reported: {
    title: 'No reported collections',
    description: 'Collections people report show here until an admin decides.',
  },
  removed: {
    title: 'No removed collections',
    description: 'Collections an admin removes show here, so they can be restored.',
  },
};

/** Feed › Collections. */
export function CollectionsPage() {
  const { canView } = useFeedPermissions();
  if (!canView) {
    return (
      <>
        <PageHeader
          title={TITLE}
          description={DESCRIPTION}
          breadcrumb={[FEED_CRUMB, areaCrumb('collections')]}
        />
        <PageContent className="pt-4 md:pt-0">
          <NoFeedAccess />
        </PageContent>
      </>
    );
  }
  return <CollectionsList />;
}

function CollectionsList() {
  const router = useRouter();
  const abilities = useFeedPermissions();
  const controls = useListControls<CollectionTab>('all', NO_FILTERS);
  const menu = useFeedMenu();
  const list = useCollectionList({
    tab: controls.tab,
    search: controls.search,
    page: controls.page,
  });
  const data = list.data;
  const count = (tab: CollectionTab) => data?.counts[tab];

  return (
    <>
      <PageHeader
        title={TITLE}
        description={DESCRIPTION}
        breadcrumb={[FEED_CRUMB, areaCrumb('collections')]}
        badge={<OverdueBadge count={data?.stats.overdue ?? 0} />}
        stats={
          data
            ? [
                { label: 'Made this week', value: formatCount(data.stats.thisWeek) },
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
          tabsLabel="Collection status"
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
          searchPlaceholder="Title or owner"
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
          columns={collectionColumns(controls.tab)}
          rowKey={(item) => item.id}
          menu={(item) => (
            <RowMenu
              itemName={item.number}
              actions={menu.rowActions(collectionMenu(item, abilities))}
              width={248}
            />
          )}
          onRowClick={(item) => router.push(itemHref('collections', item.id))}
          loadingLabel="Loading collections…"
          errorCopy={{
            title: 'We couldn’t load collections',
            description:
              'Candidates can still make collections. Try again, and if it keeps happening tell the platform team.',
          }}
          emptyArea={{ icon: Library, ...EMPTY_TABS.all }}
          emptyTab={EMPTY_TABS[controls.tab]}
          noResults={(search) => ({
            title: `No collections match “${search}”`,
            description: 'Check the spelling, or search by the owner’s full name.',
          })}
          noun="collections"
          footer={(from, to, total) =>
            showingLabel(
              from,
              to,
              total,
              controls.tab === 'all' ? 'collections' : `${controls.tab} collections`,
            )
          }
        />
      </PageContent>
      {menu.dialog}
    </>
  );
}
