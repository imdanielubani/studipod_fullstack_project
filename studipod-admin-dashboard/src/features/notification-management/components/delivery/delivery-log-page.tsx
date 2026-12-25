'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, CircleCheck, Inbox } from 'lucide-react';
import { useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { ContentCard } from '@/components/shared/content-state';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Toolbar } from '@/features/examination-management/components/shared/catalogue-page';
import {
  FilterMenu,
  SearchField,
  SegmentedTabs,
} from '@/features/examination-management/components/shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';
import {
  ListEmpty,
  LoadError,
  NoResults,
} from '@/features/examination-management/components/shared/states';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';
import { initialsOf } from '@/features/moderation-management/components/moderation-ui';
import { useAdminRealtimeEvent } from '@/services/realtime/use-admin-realtime';

import {
  CHANNELS,
  DELIVERIES_PAGE_SIZE,
  type Channel,
  type DeliveryRow,
  type DeliveryTab,
} from '../../api/contract';
import { notificationKeys, useDeliveryList } from '../../api/queries';
import {
  CHANNEL_LABELS,
  DELIVERY_BADGES,
  formatCount,
  formatWhen,
  isChannel,
} from '../../lib/format';
import { useNotificationPermissions } from '../../lib/permissions';
import { NOTIFICATIONS_CRUMB, NoNotificationsAccess } from '../notifications-ui';
import { DeliveryDialog } from './delivery-dialog';

const SEARCH_DELAY_MS = 300;

/** The message name opens its details, so the log works from the keyboard too. */
const columnsFor = (onOpen: (row: DeliveryRow) => void): ReadonlyArray<Column<DeliveryRow>> => [
  {
    key: 'message',
    header: 'Message',
    width: 260,
    cell: (row) => (
      <button
        type="button"
        onClick={() => onOpen(row)}
        aria-label={`${row.name}, ${row.shortId}, to ${row.user.name}`}
        className="block w-full min-w-0 rounded-sm text-left focus-visible:shadow-focus focus-visible:outline-none"
      >
        <TwoLine primary={row.name} secondary={row.shortId} />
      </button>
    ),
  },
  {
    key: 'to',
    header: 'To',
    width: 260,
    cell: (row) => (
      <span className="flex min-w-0 items-center gap-2.5">
        <Avatar initials={initialsOf(row.user.name)} photoUrl={row.user.photoUrl} />
        <TwoLine primary={row.user.name} secondary={row.user.shortId} />
      </span>
    ),
  },
  {
    key: 'channel',
    header: 'Channel',
    width: 120,
    cell: (row) => CHANNEL_LABELS[row.channel],
    hideOnPhone: true,
  },
  {
    key: 'sent',
    header: 'Sent',
    width: 160,
    cell: (row) => formatWhen(row.createdAt),
  },
  {
    key: 'status',
    header: 'Status',
    cell: (row) => {
      const badge = DELIVERY_BADGES[row.status];
      return (
        <span className="flex items-center justify-between gap-2">
          <Badge tone={badge.tone} showDot>
            {badge.label}
          </Badge>
          <ChevronRight aria-hidden className="size-4 text-icon max-md:hidden" />
        </span>
      );
    },
  },
];

const CHANNEL_OPTIONS = [
  { value: 'all', label: 'All channels' },
  ...CHANNELS.map((channel) => ({ value: channel, label: CHANNEL_LABELS[channel] })),
];

/** Notifications › Delivery log: what was sent today, what was skipped and what failed. */
export function DeliveryLogPage() {
  const queryClient = useQueryClient();
  const { canView, canManage } = useNotificationPermissions();
  const [tab, setTab] = useState<DeliveryTab>('all');
  const [channel, setChannel] = useState<Channel | 'all'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<DeliveryRow | null>(null);
  const term = useDebouncedValue(search.trim(), SEARCH_DELAY_MS);
  const columns = columnsFor(setOpen);

  const list = useDeliveryList({ status: tab, channel, search: term, page }, canView);
  const data = list.data;
  const counts = data?.counts;

  // A failure elsewhere shows here straight away.
  useAdminRealtimeEvent(
    'notifications:failed',
    () => void queryClient.invalidateQueries({ queryKey: notificationKeys.deliveries() }),
    canView,
  );

  const pageCount = data ? Math.max(1, Math.ceil(data.total / DELIVERIES_PAGE_SIZE)) : 1;
  const shown = data?.items.length ?? 0;
  const first = (page - 1) * DELIVERIES_PAGE_SIZE + 1;
  const summary = data
    ? `Showing ${first}–${first + shown - 1} of ${formatCount(data.total)}${
        term ? ' in 30 days' : ' today'
      } · newest first`
    : '';
  const isFiltered = Boolean(term) || channel !== 'all';
  const failedToday = counts?.failedToday ?? 0;

  const reset = () => {
    setSearch('');
    setChannel('all');
    setPage(1);
  };

  return (
    <>
      <PageHeader
        title="Delivery log"
        badge={
          counts ? (
            failedToday > 0 ? (
              <Badge tone="danger" showDot>
                {`${formatCount(failedToday)} failed today`}
              </Badge>
            ) : (
              <Badge tone="success" showDot>
                None failed
              </Badge>
            )
          ) : undefined
        }
        description="Today’s messages. Search looks back 30 days. What they said isn’t kept."
        breadcrumb={[NOTIFICATIONS_CRUMB, { label: 'Delivery log' }]}
        stats={
          canView && counts
            ? [
                { label: 'Sent today', value: formatCount(counts.today) },
                { label: 'Failed today', value: formatCount(counts.failedToday) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent className="pt-4 md:pt-0">
        <ContentCard className="overflow-hidden">
          {!canView ? (
            <NoNotificationsAccess />
          ) : (
            <>
              <Toolbar
                tabs={
                  <SegmentedTabs
                    label="Show"
                    value={tab}
                    onChange={(next) => {
                      setTab(next);
                      setPage(1);
                    }}
                    tabs={[
                      { key: 'all', label: 'All' },
                      { key: 'failed', label: 'Failed', count: counts?.failedToday },
                    ]}
                  />
                }
              >
                <SearchField
                  value={search}
                  onChange={(value) => {
                    setSearch(value);
                    setPage(1);
                  }}
                  placeholder="Name or message"
                  label="Search the delivery log"
                />
                <FilterMenu
                  label="Channel"
                  options={CHANNEL_OPTIONS}
                  value={channel}
                  onChange={(value) => {
                    setChannel(isChannel(value) ? value : 'all');
                    setPage(1);
                  }}
                  width={180}
                />
              </Toolbar>
              {list.isPending ? (
                <ListSkeleton columns={columns} label="Loading the delivery log…" rows={8} />
              ) : (
                <div
                  className="transition-opacity data-[updating=true]:opacity-60"
                  data-updating={list.isPlaceholderData}
                >
                  <DataList
                    label="Messages sent"
                    columns={columns}
                    rows={list.isError ? [] : (data?.items ?? [])}
                    rowKey={(row) => row.id}
                    onRowClick={setOpen}
                    empty={
                      list.isError ? (
                        <LoadError
                          title="We couldn’t load the delivery log"
                          error={list.error}
                          onRetry={() => void list.refetch()}
                          isRetrying={list.isFetching}
                        />
                      ) : isFiltered ? (
                        <NoResults
                          title={term ? `Nothing matches “${term}”` : 'Nothing on this channel'}
                          description="Check the name or message, or try another channel."
                          onClear={reset}
                        />
                      ) : tab === 'failed' ? (
                        <ListEmpty
                          icon={CircleCheck}
                          title="Nothing failed today"
                          description="Messages that fail show here."
                        />
                      ) : (
                        <ListEmpty
                          icon={Inbox}
                          title="Nothing sent yet today"
                          description="Messages show here as StudiPod sends them."
                        />
                      )
                    }
                  />
                </div>
              )}
              {data && shown > 0 && !list.isError ? (
                <Pagination
                  page={page}
                  pageCount={pageCount}
                  onChange={setPage}
                  summary={summary}
                />
              ) : null}
            </>
          )}
        </ContentCard>
      </PageContent>
      {open ? (
        <DeliveryDialog row={open} canManage={canManage} onClose={() => setOpen(null)} />
      ) : null}
    </>
  );
}
