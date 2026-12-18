'use client';

import { CalendarRange } from 'lucide-react';
import type { Route } from 'next';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState, SECTION_STATE_HEIGHT } from '@/components/shared/empty-state';
import {
  KpiTile,
  KpiTileSkeleton,
  WidgetSkeleton,
} from '@/features/dashboard-overview/components/dashboard-widgets';
import { SegmentedTabs } from '@/features/examination-management/components/shared/controls';

import { cn } from '@/lib/utils';
import { ApiError } from '@/services/http/api-error';

import { PERIODS, type MatchingActivity, type Period } from '../../api/contract';
import { useMatchingActivity } from '../../api/queries';
import {
  DEFAULT_PERIOD,
  PERIOD_LABELS,
  activityQueryFrom,
  isPeriod,
  rangeIssueMessage,
  type RangeErrors,
} from '../../lib/activity-range';
import { useMatchingPermissions } from '../../lib/permissions';
import { formatCount, formatPercent, formatReplyTime } from '../../lib/rules';
import { LoadErrorState, MATCHING_CRUMB, NoMatchingAccess } from '../matching-ui';
import { DailyChart, FunnelCard, ScoreBandsCard, SupplyCard } from './activity-charts';
import { CustomRangeForm } from './custom-range-form';
import { RequestsLog } from './requests-log';

/** The server's complaints about a custom range, by field, for the form. */
function rangeErrorsOf(error: unknown): RangeErrors | undefined {
  if (!(error instanceof ApiError) || error.code !== 'VALIDATION_FAILED') return undefined;
  const errors: RangeErrors = {};
  for (const { field, issue } of error.fieldErrors) {
    if (field === 'from' || field === 'to') errors[field] = rangeIssueMessage(field, issue);
  }
  return Object.keys(errors).length > 0 ? errors : undefined;
}

/** "1 report", "3 reports". */
function plural(count: number, one: string, many: string): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

function kpis(activity: MatchingActivity) {
  const { totals } = activity;
  return [
    {
      key: 'sent',
      label: 'Requests sent',
      value: formatCount(totals.sent),
      detail: `${formatCount(totals.pending)} still waiting for a reply`,
    },
    {
      key: 'accepted',
      label: 'Accepted',
      value: formatPercent(totals.acceptanceRate),
      detail: `${formatCount(totals.accepted)} accepted, ${formatCount(totals.declined)} declined, ${formatCount(totals.expired)} expired`,
    },
    {
      key: 'reply',
      label: 'Usual reply time',
      value: formatReplyTime(totals.medianReplyHours),
      detail: 'Half of the answers came faster',
    },
    {
      key: 'connections',
      label: 'New partners',
      value: formatCount(totals.newConnections),
      detail: plural(totals.removedConnections, 'connection removed', 'connections removed'),
    },
    {
      key: 'limit',
      label: 'Weekly limit reached',
      value: formatCount(totals.limitReached),
      detail: 'Times a candidate couldn’t send another request',
    },
    {
      key: 'safety',
      label: 'Blocks and reports',
      value: formatCount(totals.blocks + totals.reports),
      detail: `${plural(totals.blocks, 'block', 'blocks')}, ${plural(totals.reports, 'report', 'reports')}`,
    },
  ];
}

/** Matching › Activity: is matching working? Requests, partners, score bands and supply. */
export function MatchingActivityPage() {
  const { canView } = useMatchingPermissions();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const requested = params.get('period');
  const period: Period = isPeriod(requested) ? requested : DEFAULT_PERIOD;
  const query = activityQueryFrom(params);
  const activity = useMatchingActivity(query);
  const isWaitingForRange = query === null;

  const goTo = (search: string) =>
    router.replace(`${pathname}${search ? `?${search}` : ''}` as Route, { scroll: false });

  const setPeriod = (next: Period) => {
    if (next === DEFAULT_PERIOD) return goTo('');
    if (next !== 'custom') return goTo(`period=${next}`);
    // Keep a range already in the address so switching back and forth doesn't lose it.
    const kept = new URLSearchParams({ period: 'custom' });
    const from = params.get('from');
    const to = params.get('to');
    if (from && to) {
      kept.set('from', from);
      kept.set('to', to);
    }
    return goTo(kept.toString());
  };

  const applyRange = (range: { from: string; to: string }) =>
    goTo(new URLSearchParams({ period: 'custom', ...range }).toString());

  const data = isWaitingForRange ? undefined : activity.data;
  const rangeErrors = period === 'custom' ? rangeErrorsOf(activity.error) : undefined;

  return (
    <>
      <PageHeader
        title="Matching activity"
        description="How candidates use Find partners: requests, new partners, which match ratings get accepted and where exams need more candidates."
        breadcrumb={[MATCHING_CRUMB, { label: 'Activity' }]}
        stats={
          data
            ? [
                { label: 'Requests', value: formatCount(data.totals.sent) },
                { label: 'Accepted', value: formatPercent(data.totals.acceptanceRate) },
                { label: 'New partners', value: formatCount(data.totals.newConnections) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent>
        {!canView ? (
          <NoMatchingAccess />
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
                onApply={applyRange}
              />
            )}

            {isWaitingForRange ? (
              <ChooseRangeState />
            ) : rangeErrors ? null : activity.isPending ? (
              <ActivitySkeleton />
            ) : activity.isError ? (
              <LoadErrorState
                title="We couldn’t load matching activity"
                error={activity.error}
                onRetry={() => void activity.refetch()}
                isRetrying={activity.isFetching}
              />
            ) : (
              <div
                key={`${activity.data.period}:${activity.data.from}`}
                className="flex flex-col gap-5 transition-opacity data-[updating=true]:opacity-60"
                data-updating={activity.isPlaceholderData}
                aria-busy={activity.isPlaceholderData}
              >
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {kpis(activity.data).map((card, index) => (
                    <KpiTile key={card.key} card={card} index={index} />
                  ))}
                </div>
                <DailyChart daily={activity.data.daily} bucket={activity.data.bucket} index={0} />
                <div className="grid items-start gap-5 lg:grid-cols-2">
                  <FunnelCard funnel={activity.data.funnel} index={1} />
                  <ScoreBandsCard bands={activity.data.scoreBands} index={2} />
                </div>
                <SupplyCard exams={activity.data.exams} index={3} />
              </div>
            )}

            <RequestsLog exams={data?.exams ?? []} index={4} />
          </div>
        )}
      </PageContent>
    </>
  );
}

/** Custom range picked but not applied yet: nothing to count until both dates are set. */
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
        description="Pick a start and end date above, then press Apply to see activity for those days."
      />
    </div>
  );
}

function ActivitySkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy aria-label="Loading matching activity">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <KpiTileSkeleton key={key} />
        ))}
      </div>
      <WidgetSkeleton />
      <div className="grid gap-5 lg:grid-cols-2">
        <WidgetSkeleton />
        <WidgetSkeleton />
      </div>
    </div>
  );
}
