'use client';

import { History } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';
import {
  DialogFrame,
  EffectList,
} from '@/features/examination-management/components/shared/dialogs';

import type { ActivityEntry, ActivityTab, WhenRange } from '../api/contract';
import { useActivityList, useFeedFilters } from '../api/queries';
import { formatCount, showingLabel } from '../lib/format';
import { useFeedPermissions } from '../lib/permissions';
import { formatFeedWhen, formatFeedWhenInSentence } from '../lib/time';
import { FeedFiltersDialog } from './feed-dialogs';
import { FeedList } from './feed-list';
import { useListControls } from './feed-menu';
import { FEED_CRUMB, NoFeedAccess, areaCrumb, itemHref } from './feed-ui';

const DEFAULT_FILTERS = { admin: 'all', when: 'week' };
const TITLE = 'Feed activity';
const DESCRIPTION = 'Every feed action an admin has taken, newest first. Kept for 12 months.';

const WHEN_OPTIONS: ReadonlyArray<{
  value: WhenRange;
  label: string;
  phrase: string;
  days: number;
}> = [
  { value: 'week', label: 'This week', phrase: 'this week', days: 7 },
  { value: 'month', label: 'Last 30 days', phrase: 'in the last 30 days', days: 30 },
  { value: 'year', label: 'Last 12 months', phrase: 'in the last 12 months', days: 365 },
];

const DEFAULT_WHEN = { value: 'week', label: 'This week', phrase: 'this week', days: 7 } as const;

const TAB_NOUNS: Record<ActivityTab, string> = {
  all: '',
  posts: 'post',
  reels: 'reel',
  comments: 'comment',
  photos: 'photo',
  collections: 'collection',
  stories: 'story',
  access: 'posting access',
};

function activityColumns(onOpen: (entry: ActivityEntry) => void): Column<ActivityEntry>[] {
  return [
    {
      key: 'when',
      header: 'When',
      width: 170,
      cell: (entry) => (
        <button
          type="button"
          onClick={() => onOpen(entry)}
          className="truncate rounded-sm text-left text-body-sm font-medium text-fg hover:text-link focus-visible:shadow-focus focus-visible:outline-none"
        >
          {formatFeedWhen(entry.at)}
        </button>
      ),
      cardCell: (entry) => `${entry.action} ${entry.target}`,
    },
    { key: 'admin', header: 'Admin', width: 160, cell: (entry) => entry.admin },
    {
      key: 'action',
      header: 'Action',
      width: 190,
      cell: (entry) => entry.action,
      hideInCard: true,
    },
    {
      key: 'target',
      header: 'Target',
      width: 220,
      cell: (entry) => (
        <TwoLine
          primary={entry.target}
          secondary={entry.target === entry.person ? entry.personExam : entry.person}
        />
      ),
      cardCell: (entry) => entry.person,
    },
    {
      key: 'reason',
      header: 'Reason',
      cell: (entry) => <TwoLine primary={entry.reason} secondary={entry.detail ?? undefined} />,
      cardCell: (entry) => entry.reason,
    },
  ];
}

/** Feed › Activity: every action, who took it and why. */
export function ActivityPage() {
  const { canView } = useFeedPermissions();
  if (!canView) {
    return (
      <>
        <PageHeader
          title={TITLE}
          description={DESCRIPTION}
          breadcrumb={[FEED_CRUMB, areaCrumb('activity')]}
        />
        <PageContent className="pt-4 md:pt-0">
          <NoFeedAccess />
        </PageContent>
      </>
    );
  }
  return <ActivityList />;
}

function ActivityList() {
  const controls = useListControls<ActivityTab>('all', DEFAULT_FILTERS);
  const [open, setOpen] = useState<ActivityEntry | null>(null);
  const filterOptions = useFeedFilters(controls.isFiltering);
  const when =
    WHEN_OPTIONS.find((option) => option.value === controls.filters.when) ?? DEFAULT_WHEN;
  const list = useActivityList({
    tab: controls.tab,
    admin: controls.filters.admin ?? 'all',
    when: when.value,
    search: controls.search,
    page: controls.page,
  });
  const data = list.data;
  const count = (tab: ActivityTab) => data?.counts[tab];

  return (
    <>
      <PageHeader
        title={TITLE}
        description={DESCRIPTION}
        breadcrumb={[FEED_CRUMB, areaCrumb('activity')]}
        stats={data ? [{ label: 'This week', value: formatCount(data.stats.thisWeek) }] : undefined}
        showStatsOnPhone={false}
      />
      <PageContent className="pt-4 md:pt-0">
        <FeedList
          label={TITLE}
          tabsLabel="Activity area"
          tabs={[
            { key: 'all', label: 'All', count: count('all') },
            { key: 'posts', label: 'Posts', count: count('posts') },
            { key: 'reels', label: 'Reels', count: count('reels') },
            { key: 'comments', label: 'Comments', count: count('comments') },
            { key: 'photos', label: 'Photos', count: count('photos') },
            { key: 'collections', label: 'Collections', count: count('collections') },
            { key: 'stories', label: 'Stories', count: count('stories') },
            {
              key: 'access',
              label: 'Posting access',
              compactLabel: 'Access',
              count: count('access'),
            },
          ]}
          tab={controls.tab}
          onTab={controls.setTab}
          searchInput={controls.searchInput}
          onSearchInput={controls.setSearchInput}
          search={controls.search}
          searchPlaceholder="Admin or target"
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
          columns={activityColumns(setOpen)}
          rowKey={(entry) => entry.id}
          onRowClick={setOpen}
          loadingLabel="Loading feed activity…"
          errorCopy={{
            title: 'We couldn’t load feed activity',
            description:
              'Nothing was lost. Try again, and if it keeps happening tell the platform team.',
          }}
          emptyArea={{
            icon: History,
            title: 'No feed actions yet',
            description: 'Every action an admin takes in the feed shows here with its reason.',
          }}
          emptyTab={{
            title:
              controls.tab === 'all'
                ? `No feed actions ${when.phrase}`
                : `No ${TAB_NOUNS[controls.tab]} actions ${when.phrase}`,
            description: 'Choose a longer time in Filters to see older actions.',
          }}
          noResults={(search) => ({
            title: `No actions match “${search}”`,
            description: 'Check the ID, or search by the admin’s full name.',
          })}
          noun="actions"
          footer={(from, to, total) =>
            showingLabel(
              from,
              to,
              total,
              `${controls.tab === 'all' ? '' : `${TAB_NOUNS[controls.tab]} `}${total === 1 ? 'action' : 'actions'} ${when.phrase}`,
            )
          }
        />
      </PageContent>
      {controls.isFiltering ? (
        <FeedFiltersDialog
          title="Filter activity"
          description="Show only the actions you want to check."
          fields={[
            {
              key: 'admin',
              label: 'Admin',
              value: controls.filters.admin ?? 'all',
              options: [
                { value: 'all', label: 'Everyone' },
                ...(filterOptions.data?.admins ?? []).map((admin) => ({
                  value: admin.id,
                  label: admin.fullName,
                })),
              ],
            },
            {
              key: 'when',
              label: 'When',
              value: controls.filters.when ?? 'week',
              options: WHEN_OPTIONS,
            },
          ]}
          defaults={DEFAULT_FILTERS}
          onApply={controls.setFilters}
          onClose={() => controls.setIsFiltering(false)}
        />
      ) : null}
      {open ? <EntryDialog entry={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

const OPEN_LABELS = {
  posts: 'Open post',
  reels: 'Open reel',
  comments: 'Open comment',
  photos: 'Open photo',
  collections: 'Open collection',
  stories: 'Open story',
} as const;

const PERSON_LABELS: Partial<Record<ActivityEntry['area'], string>> = {
  access: 'Candidate',
  collections: 'Owner',
  stories: 'Owner',
};

/** One action in full: who, when, why, and how the person was told. */
export function EntryDialog({ entry, onClose }: { entry: ActivityEntry; onClose: () => void }) {
  const details = [
    `${PERSON_LABELS[entry.area] ?? 'Author'}: ${entry.person}, ${entry.personExam}`,
    `Reason: ${entry.reason}`,
    ...(entry.detail
      ? [
          entry.action === 'Paused posting'
            ? `Paused for ${entry.detail}`
            : entry.detail === 'Early'
              ? 'Restored before the pause ended'
              : entry.detail,
        ]
      : []),
    entry.told ? `${entry.person} was told ${entry.told}` : `${entry.person} wasn’t told`,
    ...(entry.confirmedWithCode ? ['Confirmed with an emailed code'] : []),
  ];
  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={History}
      tone="brand"
      title={`${entry.action} ${entry.target === entry.person ? `for ${entry.person}` : entry.target}`}
      description={`By ${entry.admin}, ${formatFeedWhenInSentence(entry.at)}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {entry.link ? (
            <Link
              href={itemHref(entry.link.area, entry.link.id)}
              className={buttonVariants({ variant: 'primary' })}
            >
              {OPEN_LABELS[entry.link.area]}
            </Link>
          ) : null}
        </>
      }
    >
      <EffectList title="Details" items={details} />
    </DialogFrame>
  );
}
