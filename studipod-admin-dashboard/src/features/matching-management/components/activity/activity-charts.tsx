'use client';

import { TriangleAlert } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

import type { MatchingActivity } from '../../api/contract';
import { RATING_LABELS, formatCount, formatPercent } from '../../lib/rules';
import { Meter, SettingsCard } from '../matching-ui';

/** Share of an exam's candidates nobody would be recommended to that needs attention. */
const SUPPLY_GAP_SHARE = 0.15;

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

/** "12 Dec" for a day, "09:00" for an hour (UTC, like the counts). */
function bucketLabel(date: string, bucket: MatchingActivity['bucket']): string {
  return bucket === 'hour'
    ? hourFormat.format(new Date(date))
    : dayFormat.format(new Date(`${date}T00:00:00Z`));
}

/** From Discover to a partner: how many people reached each step. */
export function FunnelCard({
  funnel,
  index,
}: {
  funnel: MatchingActivity['funnel'];
  index: number;
}) {
  const top = funnel[0]?.users ?? 0;
  return (
    <SettingsCard
      index={index}
      title="From Discover to a partner"
      subtitle="People who reached each step in this period."
    >
      <ol className="flex flex-col gap-3.5">
        {funnel.map((step, stepIndex) => {
          const previous = funnel[stepIndex - 1];
          return (
            <li key={step.key} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-body-sm font-medium text-fg">{step.label}</span>
                <span className="text-body-sm text-fg tabular-nums">
                  {formatCount(step.users)}
                  {previous && previous.users > 0 ? (
                    <span className="ml-2 text-caption text-fg-secondary">
                      {formatPercent(step.users / previous.users)} of the step before
                    </span>
                  ) : null}
                </span>
              </div>
              <Meter value={top ? step.users / top : 0} />
            </li>
          );
        })}
      </ol>
    </SettingsCard>
  );
}

/**
 * Requests sent and accepted per day (or per hour for a single day), as paired bars with a
 * readable table for screen readers.
 */
export function DailyChart({
  daily,
  bucket,
  index,
}: {
  daily: MatchingActivity['daily'];
  bucket: MatchingActivity['bucket'];
  index: number;
}) {
  const unit = bucket === 'hour' ? 'hour' : 'day';
  const dayLabel = (date: string) => bucketLabel(date, bucket);
  const peak = Math.max(1, ...daily.map((day) => day.sent));
  const first = daily[0];
  const middle = daily[Math.floor(daily.length / 2)];
  const last = daily[daily.length - 1];
  const isDense = daily.length > 31;

  return (
    <SettingsCard
      index={index}
      title={`Requests each ${unit}`}
      subtitle={
        bucket === 'hour'
          ? 'Sent, and how many of those were accepted. Times are UTC.'
          : 'Sent, and how many of those were accepted.'
      }
      action={
        <div aria-hidden className="flex items-center gap-4 text-caption text-fg-secondary">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-brand-soft ring-1 ring-action/30" />
            Sent
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-action" />
            Accepted
          </span>
        </div>
      }
    >
      <div aria-hidden className="flex flex-col gap-2">
        <div className={cn('flex h-44 items-end', isDense ? 'gap-px' : 'gap-1 md:gap-1.5')}>
          {daily.map((day, dayIndex) => (
            <div
              key={day.date}
              title={`${dayLabel(day.date)}: ${day.sent} sent, ${day.accepted} accepted`}
              className="relative flex h-full min-w-0 flex-1 items-end"
            >
              <div
                className="relative w-full origin-bottom overflow-hidden rounded-t-sm bg-brand-soft motion-safe:animate-in motion-safe:ease-ui-out motion-safe:animation-duration-300 motion-safe:fade-in-0 motion-safe:fill-mode-backwards motion-safe:slide-in-from-bottom-2"
                style={{
                  height: `${(day.sent / peak) * 100}%`,
                  animationDelay: `${Math.min(dayIndex * 12, 360)}ms`,
                }}
              >
                <div
                  className="absolute inset-x-0 bottom-0 bg-action"
                  style={{ height: `${day.sent ? (day.accepted / day.sent) * 100 : 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-between text-caption text-fg-tertiary">
          <span>{first ? dayLabel(first.date) : ''}</span>
          <span className="max-sm:hidden">{middle ? dayLabel(middle.date) : ''}</span>
          <span>{last ? dayLabel(last.date) : ''}</span>
        </div>
      </div>
      <table className="sr-only">
        <caption>{`Requests each ${unit}`}</caption>
        <thead>
          <tr>
            <th scope="col">{bucket === 'hour' ? 'Hour' : 'Day'}</th>
            <th scope="col">Sent</th>
            <th scope="col">Accepted</th>
          </tr>
        </thead>
        <tbody>
          {daily.map((day) => (
            <tr key={day.date}>
              <th scope="row">{dayLabel(day.date)}</th>
              <td>{day.sent}</td>
              <td>{day.accepted}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </SettingsCard>
  );
}

/** Acceptance by score band: higher bands should be accepted more often. */
export function ScoreBandsCard({
  bands,
  index,
}: {
  bands: MatchingActivity['scoreBands'];
  index: number;
}) {
  const rates = bands.map((band) => band.rate);
  const isOrdered = rates.every(
    (rate, rateIndex) => rateIndex === 0 || rate <= (rates[rateIndex - 1] ?? 1),
  );
  return (
    <SettingsCard
      index={index}
      title="Accepted by match rating"
      subtitle={
        isOrdered
          ? 'Better matches are accepted more often, so the score is working.'
          : 'Lower ratings are accepted as often as higher ones. The weights may need changing.'
      }
    >
      <ul className="flex flex-col gap-3.5">
        {bands.map((band) => (
          <li key={band.band} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-body-sm font-medium text-fg">{RATING_LABELS[band.band]}</span>
              <span className="text-body-sm text-fg tabular-nums">
                {formatPercent(band.rate)}
                <span className="ml-2 text-caption text-fg-secondary">
                  {formatCount(band.accepted)} of {formatCount(band.sent)}
                </span>
              </span>
            </div>
            <Meter value={band.rate} tone={band.band === 'fair' ? 'muted' : 'success'} />
          </li>
        ))}
      </ul>
    </SettingsCard>
  );
}

/** Exams where candidates have nobody to match with. */
export function SupplyCard({ exams, index }: { exams: MatchingActivity['exams']; index: number }) {
  return (
    <SettingsCard
      index={index}
      title="Candidates per exam"
      subtitle="Eligible candidates, and how many get no recommendations (nobody at the minimum score). Discover still lists everyone on their exam."
    >
      {exams.length === 0 ? (
        <p className="rounded-lg bg-canvas p-4 text-body-sm text-fg-secondary">
          No candidates have finished onboarding yet.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {exams.map((exam) => {
            const share = exam.candidates ? exam.withoutMatches / exam.candidates : 0;
            const isGap = share >= SUPPLY_GAP_SHARE;
            return (
              <li key={exam.examId} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="truncate text-body-sm font-medium text-fg">{exam.name}</p>
                  <p className="text-caption text-fg-secondary tabular-nums">
                    {formatCount(exam.candidates)} candidates · {formatCount(exam.withoutMatches)}{' '}
                    without a match
                  </p>
                </div>
                {isGap ? (
                  <Badge tone="warning">
                    <TriangleAlert aria-hidden className="size-3" />
                    {formatPercent(share)} unmatched
                  </Badge>
                ) : (
                  <span className="text-caption text-fg-secondary tabular-nums">
                    {formatPercent(share)} unmatched
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </SettingsCard>
  );
}
