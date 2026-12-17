'use client';

import { UserCheck } from 'lucide-react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { RowMenu } from '@/features/examination-management/components/shared/controls';
import type { Column } from '@/features/examination-management/components/shared/data-list';

import type { AccessItem } from '../api/contract';
import { useFeed } from '../api/queries';
import { ACCESS_STATUS, formatCount, matches, showingLabel } from '../lib/format';
import { useFeedPermissions } from '../lib/permissions';
import { formatFeedDay } from '../lib/time';
import { accessMenu } from './feed-actions';
import { FeedFiltersDialog } from './feed-dialogs';
import { FeedList } from './feed-list';
import { LinkCell, examOptions, useFeedMenu, useListControls } from './feed-menu';
import { FEED_CRUMB, NoFeedAccess, StatusBadge, areaCrumb, userHref } from './feed-ui';

type AccessTab = 'paused' | 'ended';
type EndsRange = 'any' | 'week' | 'month';

const DEFAULT_FILTERS = { exam: 'all', ends: 'any' };
const TITLE = 'Posting access';
const DESCRIPTION = 'Candidates who can’t post right now. They can still read and like posts.';
const DAY_MS = 24 * 60 * 60 * 1000;

const ENDS_OPTIONS: ReadonlyArray<{ value: EndsRange; label: string }> = [
  { value: 'any', label: 'Any time' },
  { value: 'week', label: 'Within 7 days' },
  { value: 'month', label: 'Within 30 days' },
];
const ENDS_DAYS: Record<Exclude<EndsRange, 'any'>, number> = { week: 7, month: 30 };

/** The pause ends (or ended) within the range from today, either way. */
function endsWithin(item: AccessItem, range: EndsRange, now: number = Date.now()): boolean {
  if (range === 'any') return true;
  return Math.abs(new Date(item.until).getTime() - now) <= ENDS_DAYS[range] * DAY_MS;
}

const isPaused = (item: AccessItem) => item.status === 'paused';

function accessColumns(tab: AccessTab): Column<AccessItem>[] {
  return [
    {
      key: 'candidate',
      header: 'Candidate',
      width: 250,
      cell: (item) => (
        <LinkCell
          href={userHref(item.person.id)}
          primary={item.person.fullName}
          secondary={item.person.email}
        />
      ),
    },
    {
      key: 'exam',
      header: 'Exam',
      width: 170,
      cell: (item) => item.person.exam,
      hideOnPhone: true,
    },
    {
      key: 'status',
      header: 'Status',
      width: 140,
      cell: (item) => <StatusBadge {...ACCESS_STATUS[item.status]} />,
    },
    { key: 'reason', header: 'Reason', width: 250, cell: (item) => item.reason },
    { key: 'by', header: 'By', width: 140, cell: (item) => item.by, hideOnPhone: true },
    {
      key: 'until',
      header: tab === 'paused' ? 'Until' : 'Ended',
      cell: (item) => formatFeedDay(item.until),
    },
  ];
}

/** Feed › Posting access: who can't post, and past pauses. */
export function AccessPage() {
  const { canView } = useFeedPermissions();
  if (!canView) {
    return (
      <>
        <PageHeader
          title={TITLE}
          description={DESCRIPTION}
          breadcrumb={[FEED_CRUMB, areaCrumb('access')]}
        />
        <PageContent className="pt-4 md:pt-0">
          <NoFeedAccess />
        </PageContent>
      </>
    );
  }
  return <AccessList />;
}

function AccessList() {
  const abilities = useFeedPermissions();
  const feed = useFeed();
  const controls = useListControls<AccessTab>('paused', DEFAULT_FILTERS);
  const menu = useFeedMenu();

  const items = feed.data?.access ?? [];
  const filtered = items.filter(
    (item) =>
      (controls.filters.exam === 'all' || item.person.exam === controls.filters.exam) &&
      endsWithin(item, controls.filters.ends as EndsRange) &&
      matches(controls.search, item.person.fullName, item.person.email),
  );
  const ofTab = (tab: AccessTab) =>
    filtered.filter((item) => (tab === 'paused' ? isPaused(item) : !isPaused(item)));
  const paused = items.filter(isPaused);
  const endsThisWeek = paused.filter((item) => endsWithin(item, 'week')).length;
  const isPausedTab = controls.tab === 'paused';

  return (
    <>
      <PageHeader
        title={TITLE}
        description={DESCRIPTION}
        breadcrumb={[FEED_CRUMB, areaCrumb('access')]}
        stats={
          feed.data
            ? [
                { label: 'Paused', value: formatCount(paused.length) },
                { label: 'Ends this week', value: formatCount(endsThisWeek) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent className="pt-4 md:pt-0">
        <FeedList
          label="Paused candidates"
          tabsLabel="Pause status"
          tabs={[
            {
              key: 'paused',
              label: 'Paused',
              count: feed.data ? ofTab('paused').length : undefined,
            },
            { key: 'ended', label: 'Ended', count: feed.data ? ofTab('ended').length : undefined },
          ]}
          tab={controls.tab}
          onTab={controls.setTab}
          searchInput={controls.searchInput}
          onSearchInput={controls.setSearchInput}
          search={controls.search}
          searchPlaceholder="Name or email"
          activeFilters={controls.activeFilters}
          onOpenFilters={() => controls.setIsFiltering(true)}
          onClearFilters={controls.clearFilters}
          isPending={feed.isPending}
          isError={feed.isError}
          isRetrying={feed.isFetching}
          onRetry={() => void feed.refetch()}
          totalInArea={isPausedTab ? 0 : items.length}
          rows={ofTab(controls.tab)}
          columns={accessColumns(controls.tab)}
          rowKey={(item) => item.id}
          menu={(item) => (
            <RowMenu
              itemName={item.person.fullName}
              actions={menu.rowActions(accessMenu(item, abilities))}
              width={232}
            />
          )}
          loadingLabel="Loading posting access…"
          errorCopy={{
            title: 'We couldn’t load posting access',
            description:
              'Pauses still apply. Try again, and if it keeps happening tell the platform team.',
          }}
          emptyArea={{
            icon: UserCheck,
            title: isPausedTab ? 'No one is paused' : 'No past pauses',
            description: isPausedTab
              ? 'Everyone can post right now.'
              : 'Pauses show here once they end or are lifted.',
          }}
          emptyTab={{
            title: 'No past pauses',
            description: 'Pauses show here once they end or are lifted.',
          }}
          noResults={(search) =>
            isPausedTab
              ? {
                  title: `No paused candidates match “${search}”`,
                  description: 'They can post. Check the Ended tab for past pauses.',
                }
              : {
                  title: `No past pauses match “${search}”`,
                  description: 'Check the spelling, or search by full name or email.',
                }
          }
          noun="candidates"
          footer={(from, to, total) =>
            showingLabel(from, to, total, total === 1 ? 'candidate' : 'candidates')
          }
        />
      </PageContent>
      {controls.isFiltering ? (
        <FeedFiltersDialog
          title="Filter candidates"
          description="Show only the pauses you want to check."
          fields={[
            {
              key: 'exam',
              label: 'Exam',
              value: controls.filters.exam ?? 'all',
              options: examOptions(
                items.map((item) => item.person.exam),
                'All exams',
                false,
              ),
            },
            {
              key: 'ends',
              label: 'Ends',
              value: controls.filters.ends ?? 'any',
              options: ENDS_OPTIONS,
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
