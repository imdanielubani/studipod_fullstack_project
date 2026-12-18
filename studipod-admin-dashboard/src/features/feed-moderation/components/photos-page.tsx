'use client';

import { ImageIcon } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { RowMenu } from '@/features/examination-management/components/shared/controls';
import {
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';

import type { PhotoItem, PhotoTab, PostedRange } from '../api/contract';
import { useFeedFilters, usePhotoList } from '../api/queries';
import {
  PHOTO_STATUS,
  POSTED_OPTIONS,
  formatCount,
  formatSize,
  quoted,
  showingLabel,
} from '../lib/format';
import { useFeedPermissions } from '../lib/permissions';
import { formatFeedWhen } from '../lib/time';
import { photoMenu } from './feed-actions';
import { FeedFiltersDialog } from './feed-dialogs';
import { FeedList } from './feed-list';
import { MediaThumb } from './review/feed-media-view';
import { examOptions, useFeedMenu, useListControls } from './feed-menu';
import {
  FEED_CRUMB,
  NoFeedAccess,
  OverdueBadge,
  StatusBadge,
  areaCrumb,
  itemHref,
} from './feed-ui';

const DEFAULT_FILTERS = { sharedWith: 'all', posted: 'any' };
const TITLE = 'Feed photos';
const DESCRIPTION =
  'Every photo shared in the feed. Photos without a description are flagged so authors can add one.';

/** The post a photo is in, when it can still be opened. */
const postHref = (item: PhotoItem): Route | null =>
  item.postId ? itemHref('posts', item.postId) : null;

/** A small copy of the image (or an icon without one), with the file name beside it. */
export function PhotoCell({ item }: { item: PhotoItem }) {
  const isVideo = item.kind === 'video';
  return (
    <div className="flex min-w-0 items-center gap-3">
      <MediaThumb src={isVideo ? item.posterUrl : item.url} isVideo={isVideo} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link
          href={itemHref('photos', item.id)}
          className="truncate rounded-sm text-body-sm font-medium text-fg hover:text-link focus-visible:shadow-focus focus-visible:outline-none"
        >
          {item.fileName}
        </Link>
        <span className="truncate text-caption text-fg-secondary">
          {isVideo ? 'Video' : 'Photo'} {item.position} of {item.ofPhotos}
        </span>
      </div>
    </div>
  );
}

function photoColumns(tab: PhotoTab): Column<PhotoItem>[] {
  const first: Column<PhotoItem> = {
    key: 'photo',
    header: 'Photo',
    width: 220,
    cell: (item) => <PhotoCell item={item} />,
    cardCell: (item) => item.fileName,
  };
  const author: Column<PhotoItem> = {
    key: 'author',
    header: 'Author',
    width: 170,
    cell: (item) => item.author.fullName,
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
    {
      key: 'post',
      header: 'In post',
      width: 240,
      cell: (item) => (
        <TwoLine primary={quoted(item.postText)} secondary={formatFeedWhen(item.postedAt)} />
      ),
      hideOnPhone: true,
    },
    author,
    {
      key: 'description',
      header: 'Description',
      width: 200,
      cell: (item) =>
        item.description ? (
          <span className="block truncate">{item.description}</span>
        ) : (
          <span className="text-fg-tertiary">No description</span>
        ),
    },
    {
      key: 'size',
      header: 'Size',
      width: 80,
      cell: (item) => formatSize(item.sizeMb),
      hideOnPhone: true,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (item) => <StatusBadge {...PHOTO_STATUS[item.status]} />,
    },
  ];
}

const EMPTY_TABS: Record<PhotoTab, { title: string; description: string }> = {
  all: {
    title: 'No photos yet',
    description: 'Photos show here as soon as candidates add them to posts.',
  },
  reported: {
    title: 'No reported photos',
    description: 'Photos people report show here until an admin decides.',
  },
  noDescription: {
    title: 'Every photo has a description',
    description: 'Photos without a description for screen readers show here.',
  },
  removed: {
    title: 'No removed photos',
    description: 'Photos an admin removes show here, so they can be restored.',
  },
};

const FOOTER_NOUNS: Record<PhotoTab, string> = {
  all: 'photos',
  reported: 'reported photos',
  noDescription: 'photos without a description',
  removed: 'removed photos',
};

/** Feed › Photos. */
export function PhotosPage() {
  const { canView } = useFeedPermissions();
  if (!canView) {
    return (
      <>
        <PageHeader
          title={TITLE}
          description={DESCRIPTION}
          breadcrumb={[FEED_CRUMB, areaCrumb('photos')]}
        />
        <PageContent className="pt-4 md:pt-0">
          <NoFeedAccess />
        </PageContent>
      </>
    );
  }
  return <PhotosList />;
}

function PhotosList() {
  const router = useRouter();
  const abilities = useFeedPermissions();
  const controls = useListControls<PhotoTab>('all', DEFAULT_FILTERS);
  const menu = useFeedMenu();
  const filterOptions = useFeedFilters(controls.isFiltering);
  const list = usePhotoList({
    tab: controls.tab,
    sharedWith: controls.filters.sharedWith ?? 'all',
    posted: (controls.filters.posted ?? 'any') as PostedRange,
    search: controls.search,
    page: controls.page,
  });
  const data = list.data;
  const count = (tab: PhotoTab) => data?.counts[tab];

  return (
    <>
      <PageHeader
        title={TITLE}
        description={DESCRIPTION}
        breadcrumb={[FEED_CRUMB, areaCrumb('photos')]}
        badge={<OverdueBadge count={data?.stats.overdue ?? 0} />}
        stats={
          data
            ? [
                { label: 'Photos this week', value: formatCount(data.stats.thisWeek) },
                { label: 'Reported', value: formatCount(data.stats.reported) },
                { label: 'No description', value: formatCount(data.stats.noDescription) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent className="pt-4 md:pt-0">
        <FeedList
          label={TITLE}
          tabsLabel="Photo status"
          tabs={[
            { key: 'all', label: 'All', count: count('all') },
            { key: 'reported', label: 'Reported', count: count('reported') },
            {
              key: 'noDescription',
              label: 'No description',
              compactLabel: 'No text',
              count: count('noDescription'),
            },
            { key: 'removed', label: 'Removed', count: count('removed') },
          ]}
          tab={controls.tab}
          onTab={controls.setTab}
          searchInput={controls.searchInput}
          onSearchInput={controls.setSearchInput}
          search={controls.search}
          searchPlaceholder="File name or author"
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
          columns={photoColumns(controls.tab)}
          rowKey={(item) => item.id}
          menu={(item) => (
            <RowMenu
              itemName={item.fileName}
              actions={menu.rowActions(photoMenu(item, abilities, postHref(item)))}
              width={248}
            />
          )}
          onRowClick={(item) => router.push(itemHref('photos', item.id))}
          loadingLabel="Loading photos…"
          errorCopy={{
            title: 'We couldn’t load photos',
            description:
              'Candidates can still post. Try again, and if it keeps happening tell the platform team.',
          }}
          emptyArea={{ icon: ImageIcon, ...EMPTY_TABS.all }}
          emptyTab={EMPTY_TABS[controls.tab]}
          noResults={(search) => ({
            title: `No photos match “${search}”`,
            description:
              'Check the spelling, or search by the file name or the author’s full name.',
          })}
          noun="photos"
          footer={(from, to, total) => showingLabel(from, to, total, FOOTER_NOUNS[controls.tab])}
        />
      </PageContent>
      {controls.isFiltering ? (
        <FeedFiltersDialog
          title="Filter photos"
          description="Show only the photos you want to check."
          fields={[
            {
              key: 'sharedWith',
              label: 'Shared with',
              value: controls.filters.sharedWith ?? 'all',
              options: examOptions(filterOptions.data?.exams ?? []),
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
