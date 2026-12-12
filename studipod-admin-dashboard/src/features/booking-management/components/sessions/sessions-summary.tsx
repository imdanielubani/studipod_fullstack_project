'use client';

import {
  KpiTile,
  KpiTileSkeleton,
  WidgetSkeleton,
} from '@/features/dashboard-overview/components/dashboard-widgets';
import { cn } from '@/lib/utils';

import type { BookingSummary } from '../../api/contract';
import { formatCount, formatPercent, plural } from '../../lib/format';
import { SettingsCard } from '../bookings-ui';

const dayFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const hourFormat = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});

function bucketLabel(at: string, bucket: BookingSummary['range']['bucket']): string {
  return bucket === 'hour' ? hourFormat.format(new Date(at)) : dayFormat.format(new Date(at));
}

function tiles({ totals }: BookingSummary) {
  const held = totals.completed + totals.cancelled + totals.noShows;
  return [
    {
      key: 'today',
      label: 'Scheduled today',
      value: formatCount(totals.scheduledToday),
      detail: `${formatCount(totals.inProgress)} in progress right now`,
    },
    {
      key: 'completed',
      label: 'Completed',
      value: formatCount(totals.completed),
      detail: held ? `${formatPercent(totals.completed / held)} of sessions due` : 'None due yet',
    },
    {
      key: 'cancelled',
      label: 'Cancelled',
      value: formatPercent(totals.cancelRate),
      detail: `${plural(totals.cancelled, 'session')}, ${formatCount(totals.lateCancellations)} late`,
    },
    {
      key: 'noShows',
      label: 'No-shows',
      value: formatPercent(totals.noShowRate),
      detail: plural(totals.noShows, 'session'),
    },
  ];
}

/** The four totals for the period, then sessions per day (or hour) by outcome. */
export function SessionsSummary({ summary }: { summary: BookingSummary }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles(summary).map((card, index) => (
          <KpiTile key={card.key} card={card} index={index} />
        ))}
      </div>
      <OutcomesChart summary={summary} index={1} />
    </>
  );
}

const SERIES = [
  { key: 'completed', label: 'Completed', swatch: 'bg-action' },
  { key: 'cancelled', label: 'Cancelled', swatch: 'bg-line-strong' },
  { key: 'noShows', label: 'No-shows', swatch: 'bg-icon-danger' },
] as const;

/** Stacked bars: completed, cancelled and no-shows, with a table for screen readers. */
function OutcomesChart({ summary, index }: { summary: BookingSummary; index: number }) {
  const { series, range } = summary;
  const unit = range.bucket === 'hour' ? 'hour' : 'day';
  const label = (at: string) => bucketLabel(at, range.bucket);
  const peak = Math.max(1, ...series.map((p) => p.completed + p.cancelled + p.noShows));
  const isDense = series.length > 31;
  const first = series[0];
  const middle = series[Math.floor(series.length / 2)];
  const last = series[series.length - 1];

  return (
    <SettingsCard
      index={index}
      title={`Sessions each ${unit}`}
      subtitle="By what happened, on the day each session was due to start. Times are UTC."
      action={
        <div
          aria-hidden
          className="flex flex-wrap items-center gap-4 text-caption text-fg-secondary"
        >
          {SERIES.map((item) => (
            <span key={item.key} className="flex items-center gap-1.5">
              <span className={cn('size-2.5 rounded-sm', item.swatch)} />
              {item.label}
            </span>
          ))}
        </div>
      }
    >
      <div aria-hidden className="flex flex-col gap-2">
        <div className={cn('flex h-44 items-end', isDense ? 'gap-px' : 'gap-1 md:gap-1.5')}>
          {series.map((point, pointIndex) => {
            const total = point.completed + point.cancelled + point.noShows;
            return (
              <div
                key={point.at}
                title={`${label(point.at)}: ${point.completed} completed, ${point.cancelled} cancelled, ${point.noShows} no-shows`}
                className="relative flex h-full min-w-0 flex-1 items-end"
              >
                <div
                  className="flex w-full origin-bottom flex-col-reverse overflow-hidden rounded-t-sm motion-safe:animate-in motion-safe:ease-ui-out motion-safe:animation-duration-300 motion-safe:fade-in-0 motion-safe:fill-mode-backwards motion-safe:slide-in-from-bottom-2"
                  style={{
                    height: `${(total / peak) * 100}%`,
                    animationDelay: `${Math.min(pointIndex * 12, 360)}ms`,
                  }}
                >
                  {SERIES.map((item) =>
                    point[item.key] > 0 ? (
                      <div
                        key={item.key}
                        className={item.swatch}
                        style={{ height: `${(point[item.key] / total) * 100}%` }}
                      />
                    ) : null,
                  )}
                </div>
                {total === 0 ? <div className="absolute inset-x-0 bottom-0 h-px bg-line" /> : null}
              </div>
            );
          })}
        </div>
        <div className="flex justify-between text-caption text-fg-tertiary">
          <span>{first ? label(first.at) : ''}</span>
          <span className="max-sm:hidden">{middle ? label(middle.at) : ''}</span>
          <span>{last ? label(last.at) : ''}</span>
        </div>
      </div>
      <table className="sr-only">
        <caption>{`Sessions each ${unit}`}</caption>
        <thead>
          <tr>
            <th scope="col">{unit === 'hour' ? 'Hour' : 'Day'}</th>
            <th scope="col">Completed</th>
            <th scope="col">Cancelled</th>
            <th scope="col">No-shows</th>
          </tr>
        </thead>
        <tbody>
          {series.map((point) => (
            <tr key={point.at}>
              <th scope="row">{label(point.at)}</th>
              <td>{point.completed}</td>
              <td>{point.cancelled}</td>
              <td>{point.noShows}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </SettingsCard>
  );
}

export function SummarySkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy aria-label="Loading session totals">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <KpiTileSkeleton key={key} />
        ))}
      </div>
      <WidgetSkeleton />
    </div>
  );
}
