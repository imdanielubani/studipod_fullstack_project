'use client';

import { CalendarClock, CalendarX, Megaphone, Users } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Pagination } from '@/features/examination-management/components/shared/data-list';
import { ListEmpty, LoadError } from '@/features/examination-management/components/shared/states';
import { cn } from '@/lib/utils';

import { ANNOUNCEMENTS_PAGE_SIZE, type Announcement, type ChannelCounts } from '../../api/contract';
import {
  announcementWhen,
  audienceWords,
  channelsLine,
  countsLine,
  scheduleWhen,
  sentByName,
} from '../../lib/announcements';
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
  /** Set when the administrator may cancel scheduled ones. */
  onCancel?: (item: Announcement) => void;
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
  onCancel,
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
          Scheduled and sent
        </h2>
        <p className="text-body-sm text-fg-secondary">
          Newest first. Scheduled ones can be cancelled until they start. Push and email numbers
          come from the delivery log, which keeps 30 days.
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
          description="Announcements you and other administrators send or schedule show here with how they were delivered."
        />
      ) : (
        <>
          <ul
            aria-label="Announcements"
            data-updating={isUpdating}
            className="divide-y divide-line transition-opacity data-[updating=true]:opacity-60"
          >
            {items?.map((item) => (
              <HistoryRow key={item.id} item={item} onCancel={onCancel} />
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

function HistoryRow({
  item,
  onCancel,
}: {
  item: Announcement;
  onCancel?: (item: Announcement) => void;
}) {
  const badge = ANNOUNCEMENT_BADGES[item.status];
  const meta = [
    sentByName(item),
    item.scheduledAt && item.status !== 'scheduled' && item.status !== 'cancelled'
      ? `Scheduled for ${announcementWhen(item.scheduledAt)}`
      : announcementWhen(item.createdAt),
    channelsLine(item),
  ].join(' · ');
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
        <p className="flex items-start gap-1.5 text-body-sm text-fg">
          <Users aria-hidden className="mt-0.5 size-3.5 shrink-0 text-icon" />
          <span className="min-w-0 break-words">{audienceWords(item.audience)}</span>
        </p>
        <p className="text-caption text-fg-tertiary">{meta}</p>
      </div>
      {item.status === 'scheduled' ? (
        <ScheduledBox item={item} onCancel={onCancel} />
      ) : item.status === 'cancelled' ? (
        <CancelledBox item={item} />
      ) : (
        <DeliveryBox item={item} />
      )}
    </li>
  );
}

function ScheduledBox({
  item,
  onCancel,
}: {
  item: Announcement;
  onCancel?: (item: Announcement) => void;
}) {
  return (
    <div className="flex flex-col gap-3 self-start rounded-lg bg-brand-soft/60 px-3.5 py-3 max-lg:w-full sm:flex-row sm:items-center sm:justify-between lg:flex-col lg:items-stretch">
      <p className="flex items-start gap-2 text-body-sm text-fg">
        <CalendarClock aria-hidden className="mt-0.5 size-4 shrink-0 text-icon-brand" />
        <span>
          <span className="block font-medium">
            {item.scheduledAt ? scheduleWhen(item.scheduledAt) : 'Scheduled'}
          </span>
          <span className="text-caption text-fg-secondary">
            Starts sending then, to everyone in this audience at that moment.
          </span>
        </span>
      </p>
      {onCancel ? (
        <Button
          variant="secondary"
          onClick={() => onCancel(item)}
          className="h-9 shrink-0 max-sm:w-full lg:self-start"
          aria-label={`Cancel “${item.title}”`}
        >
          Cancel
        </Button>
      ) : null}
    </div>
  );
}

function CancelledBox({ item }: { item: Announcement }) {
  const who = item.cancelledBy?.name ?? 'A former administrator';
  return (
    <p className="flex items-start gap-2 self-start rounded-lg bg-canvas px-3.5 py-3 text-body-sm text-fg-secondary max-lg:w-full">
      <CalendarX aria-hidden className="mt-0.5 size-4 shrink-0 text-icon" />
      <span>
        {`Cancelled by ${who}${item.cancelledAt ? `, ${announcementWhen(item.cancelledAt)}` : ''}. Nobody got it.`}
      </span>
    </p>
  );
}

function DeliveryBox({ item }: { item: Announcement }) {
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
