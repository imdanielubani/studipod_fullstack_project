'use client';

import { CalendarRange } from 'lucide-react';
import type { Route } from 'next';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState, SECTION_STATE_HEIGHT } from '@/components/shared/empty-state';
import { SegmentedTabs } from '@/features/examination-management/components/shared/controls';
import { PERIODS, type Period } from '@/features/matching-management/api/contract';
import { CustomRangeForm } from '@/features/matching-management/components/activity/custom-range-form';
import {
  DEFAULT_PERIOD,
  PERIOD_LABELS,
  activityQueryFrom,
  isPeriod,
  rangeIssueMessage,
  type RangeErrors,
} from '@/features/matching-management/lib/activity-range';
import { cn } from '@/lib/utils';
import { ApiError } from '@/services/http/api-error';

import { useBookingSummary } from '../../api/queries';
import { formatCount, formatPercent } from '../../lib/format';
import { useBookingsPermissions } from '../../lib/permissions';
import { BOOKINGS_CRUMB, LoadErrorState, NoBookingsAccess } from '../bookings-ui';
import { SessionsList } from './sessions-list';
import { SessionsSummary, SummarySkeleton } from './sessions-summary';

/** The server's complaints about a custom range, by field, for the form. */
function rangeErrorsOf(error: unknown): RangeErrors | undefined {
  if (!(error instanceof ApiError) || error.code !== 'VALIDATION_FAILED') return undefined;
  const errors: RangeErrors = {};
  for (const { field, issue } of error.fieldErrors) {
    if (field === 'from' || field === 'to') errors[field] = rangeIssueMessage(field, issue);
  }
  return Object.keys(errors).length > 0 ? errors : undefined;
}

/** Bookings › Sessions: how sessions are going, then every session by tab. */
export function SessionsPage() {
  const { canView } = useBookingsPermissions();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const requested = params.get('period');
  const period: Period = isPeriod(requested) ? requested : DEFAULT_PERIOD;
  const query = activityQueryFrom(params);
  const summary = useBookingSummary(canView ? query : null);
  const isWaitingForRange = query === null;

  const goTo = (search: string) =>
    router.replace(`${pathname}${search ? `?${search}` : ''}` as Route, { scroll: false });

  const setPeriod = (next: Period) => {
    if (next === DEFAULT_PERIOD) return goTo('');
    if (next !== 'custom') return goTo(`period=${next}`);
    const kept = new URLSearchParams({ period: 'custom' });
    const from = params.get('from');
    const to = params.get('to');
    if (from && to) {
      kept.set('from', from);
      kept.set('to', to);
    }
    return goTo(kept.toString());
  };

  const data = isWaitingForRange ? undefined : summary.data;
  const rangeErrors = period === 'custom' ? rangeErrorsOf(summary.error) : undefined;

  return (
    <>
      <PageHeader
        title="Sessions"
        description="Study sessions between candidates: what is coming up, what is waiting for an answer, what is live and what happened."
        breadcrumb={[BOOKINGS_CRUMB, { label: 'Sessions' }]}
        stats={
          data
            ? [
                { label: 'Today', value: formatCount(data.totals.scheduledToday) },
                { label: 'In progress', value: formatCount(data.totals.inProgress) },
                { label: 'No-shows', value: formatPercent(data.totals.noShowRate) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent>
        {!canView ? (
          <NoBookingsAccess />
        ) : (
          <div className="flex flex-col gap-5">
            <div className="rounded-xl border border-line bg-surface p-2 shadow-elevation-sm md:w-fit">
              <SegmentedTabs
                label="Period"
                tabs={PERIODS.map((key) => ({
                  key,
                  label: PERIOD_LABELS[key].label,
                  compactLabel: PERIOD_LABELS[key].short,
                }))}
                value={period}
                onChange={setPeriod}
              />
            </div>

            {period === 'custom' && (
              <CustomRangeForm
                key={`${params.get('from') ?? ''}:${params.get('to') ?? ''}`}
                from={query?.from ?? ''}
                to={query?.to ?? ''}
                serverErrors={rangeErrors}
                onApply={(range) =>
                  goTo(new URLSearchParams({ period: 'custom', ...range }).toString())
                }
              />
            )}

            {isWaitingForRange ? (
              <ChooseRangeState />
            ) : rangeErrors ? null : summary.isPending ? (
              <SummarySkeleton />
            ) : summary.isError ? (
              <LoadErrorState
                title="We couldn’t load the session totals"
                error={summary.error}
                onRetry={() => void summary.refetch()}
                isRetrying={summary.isFetching}
              />
            ) : (
              <div
                key={`${period}:${summary.data.range.from}`}
                className="flex flex-col gap-5 transition-opacity data-[updating=true]:opacity-60"
                data-updating={summary.isPlaceholderData}
                aria-busy={summary.isPlaceholderData}
              >
                <SessionsSummary summary={summary.data} />
              </div>
            )}

            <SessionsList index={2} />
          </div>
        )}
      </PageContent>
    </>
  );
}

function ChooseRangeState() {
  return (
    <div
      className={cn(
        'flex items-center justify-center rounded-xl border border-dashed border-line-strong bg-surface px-5 py-16 motion-safe:animate-in motion-safe:animation-duration-200 motion-safe:slide-in-from-bottom-1',
        SECTION_STATE_HEIGHT,
      )}
    >
      <EmptyState
        icon={CalendarRange}
        tone="brand"
        title="Choose a date range"
        description="Pick a start and end date above, then press Apply to see session totals for those days."
      />
    </div>
  );
}
