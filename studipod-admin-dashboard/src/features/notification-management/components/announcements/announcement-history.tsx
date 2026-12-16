'use client';

import { Megaphone } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Pagination } from '@/features/examination-management/components/shared/data-list';
import { ListEmpty, LoadError } from '@/features/examination-management/components/shared/states';
import { cn } from '@/lib/utils';

import { ANNOUNCEMENTS_PAGE_SIZE, type Announcement, type ChannelCounts } from '../../api/contract';
import { announcementWhen, channelsLine, countsLine, sentByName } from '../../lib/announcements';
import { ANNOUNCEMENT_BADGES, formatCount } from '../../lib/format';
import { enter } from '../notifications-ui';

type HistoryProps = {
  items: ReadonlyArray<Announcement> | undefined;
  total: number;
  page: number;
  onPage: (page: number) => void;
  isPending: boolean;
  isUpdating: boolean;
  error: unknown;
  onRetry: () => void;
  isRetrying: boolean;
};

/** Earlier announcements, newest first, with what happened on each channel. */
export function AnnouncementHistory({
  items,
  total,
  page,
  onPage,
  isPending,
  isUpdating,
  error,
  onRetry,
  isRetrying,
}: HistoryProps) {
  const motion = enter(2);
  const pageCount = Math.max(1, Math.ceil(total / ANNOUNCEMENTS_PAGE_SIZE));
  const shown = items?.length ?? 0;
  const first = (page - 1) * ANNOUNCEMENTS_PAGE_SIZE + 1;
  const summary =
    total <= ANNOUNCEMENTS_PAGE_SIZE
      ? `Showing ${formatCount(shown)} of ${formatCount(total)}`
      : `Showing ${first} to ${first + shown - 1} of ${formatCount(total)}`;

  return (
    <section
      aria-labelledby="announcement-history"
      style={motion.style}
      className={cn(
        'flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-elevation-sm',
        motion.className,
      )}
    >
      <div className="flex flex-col gap-0.5 border-b border-line px-5 py-4 md:px-6">
        <h2 id="announcement-history" className="text-h4 font-semibold text-fg">
          Sent announcements
        </h2>
        <p className="text-body-sm text-fg-secondary">
          Newest first. Push and email numbers come from the delivery log, which keeps 30 days.
        </p>
      </div>
      {isPending ? (
        <HistorySkeleton />
      ) : error ? (
        <LoadError
          title="We couldn’t load the announcements"
          error={error}
          onRetry={onRetry}
          isRetrying={isRetrying}
        />
      ) : shown === 0 ? (
        <ListEmpty
          icon={Megaphone}
          title="No announcements yet"
          description="Announcements you and other administrators send show here with how they were delivered."
        />
      ) : (
        <>
          <ul
            aria-label="Sent announcements"
            data-updating={isUpdating}
            className="divide-y divide-line transition-opacity data-[updating=true]:opacity-60"
          >
            {items?.map((item) => (
              <HistoryRow key={item.id} item={item} />
            ))}
          </ul>
          {total > 0 ? (
            <Pagination page={page} pageCount={pageCount} onChange={onPage} summary={summary} />
          ) : null}
        </>
      )}
    </section>
  );
}

function HistoryRow({ item }: { item: Announcement }) {
  const badge = ANNOUNCEMENT_BADGES[item.status];
  const isDone = item.status === 'sent' || item.status === 'failed';
  const channel = (isOn: boolean, counts: ChannelCounts) =>
    isOn ? (isDone || counts.delivered > 0 ? countsLine(counts) : 'Waiting to send') : 'Not sent';
  const rows = [
    {
      label: 'In-app',
      value:
        isDone || item.counts.inApp > 0
          ? `${formatCount(item.counts.inApp)} created`
          : 'Waiting to send',
    },
    { label: 'Push', value: channel(item.push, item.counts.push) },
    { label: 'Email', value: channel(item.email, item.counts.email) },
  ];
  return (
    <li className="grid gap-4 px-5 py-4 md:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-body-md font-medium break-words text-fg">{item.title}</p>
          <Badge tone={badge.tone} showDot>
            {badge.label}
          </Badge>
        </div>
        <p className="text-body-sm break-words text-fg-secondary">{item.body}</p>
        <p className="text-caption text-fg-tertiary">
          {`${sentByName(item)} · ${announcementWhen(item.createdAt)} · ${channelsLine(item)}`}
        </p>
      </div>
      <dl
        aria-label={`Delivery of ${item.title}`}
        className="flex flex-col gap-1.5 rounded-lg bg-canvas px-3.5 py-3"
      >
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-4 text-body-sm">
            <dt className="shrink-0 text-fg-secondary">{row.label}</dt>
            <dd className="min-w-0 text-right font-medium text-fg">{row.value}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

function HistorySkeleton() {
  return (
    <div aria-busy aria-label="Loading the announcements" className="divide-y divide-line">
      {[0, 1, 2].map((key) => (
        <div key={key} className="grid gap-4 px-5 py-4 md:px-6 lg:grid-cols-[1fr_22rem]">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-56" />
            <Skeleton className="h-4 w-full max-w-md" />
            <Skeleton className="h-3 w-40" />
          </div>
          <Skeleton className="h-20 w-full" />
        </div>
      ))}
    </div>
  );
}
