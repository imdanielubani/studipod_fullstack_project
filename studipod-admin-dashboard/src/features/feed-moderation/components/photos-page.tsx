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

import type { PhotoItem } from '../api/contract';
import { useFeed } from '../api/queries';
import {
  PHOTO_STATUS,
  POSTED_OPTIONS,
  formatCount,
  formatSize,
  inRange,
  isOverdue,
  matches,
  postOf,
  quoted,
  showingLabel,
  type PostedRange,
} from '../lib/format';
import { useFeedPermissions } from '../lib/permissions';
import { formatFeedWhen, isWithinDays } from '../lib/time';
import { photoMenu } from './feed-actions';
import { FeedFiltersDialog } from './feed-dialogs';
import { FeedList } from './feed-list';
import { examOptions, useFeedMenu, useListControls } from './feed-menu';
import {
  FEED_CRUMB,
  NoFeedAccess,
  OverdueBadge,
  StatusBadge,
  areaCrumb,
  itemHref,
} from './feed-ui';

type PhotoTab = 'all' | 'reported' | 'noDescription' | 'removed';

const DEFAULT_FILTERS = { sharedWith: 'all', posted: 'any' };
const TITLE = 'Feed photos';
const DESCRIPTION =
  'Every photo shared in the feed. Photos without a description are flagged so authors can add one.';

const needsDescription = (item: PhotoItem) =>
  item.description === null && item.status !== 'removed';

const TAB_FILTERS: Record<PhotoTab, (item: PhotoItem) => boolean> = {
  all: () => true,
  reported: (item) => item.reports > 0,
  noDescription: needsDescription,
  removed: (item) => item.status === 'removed',
};

/** A square tile standing in for the image, with the file name beside it. */
export function PhotoCell({ item }: { item: PhotoItem }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-md border border-line bg-canvas text-icon"
      >
        <ImageIcon className="size-[18px]" />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link
          href={itemHref('photos', item.id)}
          className="truncate rounded-sm text-body-sm font-medium text-fg hover:text-link focus-visible:shadow-focus focus-visible:outline-none"
        >
          {item.fileName}
        </Link>
        <span className="truncate text-caption text-fg-secondary">
          Photo {item.position} of {item.ofPhotos}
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
  const feed = useFeed();
  const controls = useListControls<PhotoTab>('all', DEFAULT_FILTERS);
  const menu = useFeedMenu();

  const items = feed.data?.photos ?? [];
  const content = feed.data?.content ?? [];
  const filtered = items.filter(
    (item) =>
      (controls.filters.sharedWith === 'all' || item.sharedWith === controls.filters.sharedWith) &&
      inRange(item.postedAt, controls.filters.posted as PostedRange) &&
      matches(controls.search, item.fileName, item.author.fullName, item.number),
  );
  const rows = filtered.filter(TAB_FILTERS[controls.tab]);
  const count = (tab: PhotoTab) =>
    feed.data ? filtered.filter(TAB_FILTERS[tab]).length : undefined;
  const postHref = (item: PhotoItem): Route | null => {
    const post = postOf(item, content);
    return post ? itemHref('posts', post.id) : null;
  };

  return (
    <>
      <PageHeader
        title={TITLE}
        description={DESCRIPTION}
        breadcrumb={[FEED_CRUMB, areaCrumb('photos')]}
        badge={<OverdueBadge count={items.filter((item) => isOverdue(item)).length} />}
        stats={
          feed.data
            ? [
                {
                  label: 'Photos this week',
                  value: formatCount(items.filter((item) => isWithinDays(item.postedAt, 7)).length),
                },
                {
                  label: 'Reported',
                  value: formatCount(items.filter((item) => item.reports > 0).length),
                },
                {
                  label: 'No description',
                  value: formatCount(items.filter(needsDescription).length),
                },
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
          isPending={feed.isPending}
          isError={feed.isError}
          isRetrying={feed.isFetching}
          onRetry={() => void feed.refetch()}
          totalInArea={items.length}
          rows={rows}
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
